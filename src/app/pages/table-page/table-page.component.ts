import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TuiAutoFocus, TuiStringHandler } from '@taiga-ui/cdk';
import { TuiButton, TuiHint, TuiIcon } from '@taiga-ui/core';
import { TuiDataList } from '@taiga-ui/core/components/data-list';
import { TuiTextfield } from '@taiga-ui/core/components/textfield';
import { TuiDropdown } from '@taiga-ui/core/directives/dropdown';
import { TuiNumberFormat } from '@taiga-ui/core/directives/number-format';
import { TuiCheckbox, TuiChevron, TuiDataListWrapper, TuiInputNumber, TuiSelect } from '@taiga-ui/kit';
import { forkJoin, of } from 'rxjs';
import { AlertService } from '../../services/alert-service/alert.service';
import { DataTypeService } from '../../services/data-types/data-type.service';
import { TableService } from '../../services/tables/table.service';
import { DataType } from '../../shared/model/data-types/data-type.model';
import { SaveTableAttributeBatchRequest, SaveTableAttributeRequest } from '../../shared/model/tables/save-table-attribute-request.model';
import { TableAttribute } from '../../shared/model/tables/table-attribute.model';

interface AttributeSnapshot {
   id: number | null;
   name: string;
   type: DataType;
   isPk: boolean;
   nullable: boolean;
   unique: boolean;
   size: number;
   isNew: boolean;
}

type AttributeFormGroup = FormGroup<{
   id: FormControl<number | null>;
   name: FormControl<string>;
   type: FormControl<DataType>;
   isPk: FormControl<boolean>;
   nullable: FormControl<boolean>;
   unique: FormControl<boolean>;
   size: FormControl<number>;
   isNew: FormControl<boolean>;
}>;

const STRING_CATEGORY_ID = 2;
const DEFAULT_STRING_SIZE = 255;

@Component({
   selector: 'app-table-page',
   imports: [
      ReactiveFormsModule,
      TuiButton,
      TuiIcon,
      TuiAutoFocus,
      TuiHint,
      TuiTextfield,
      TuiSelect,
      TuiChevron,
      TuiDataListWrapper,
      TuiDropdown,
      TuiDataList,
      TuiInputNumber,
      TuiNumberFormat,
      TuiCheckbox,
   ],
   templateUrl: './table-page.component.html',
   styleUrl: './table-page.component.css',
   changeDetection: ChangeDetectionStrategy.OnPush
})
export class TablePageComponent implements OnInit {
   private readonly activatedRoute = inject(ActivatedRoute);
   private readonly router = inject(Router);
   private readonly destroyRef = inject(DestroyRef);
   private readonly tableService = inject(TableService);
   private readonly dataTypeService = inject(DataTypeService);
   private readonly alertService = inject(AlertService);

   private readonly attributeSnapshots = new WeakMap<AttributeFormGroup, AttributeSnapshot>();

   protected readonly currentTable = this.tableService.currentTable;
   protected readonly dataTypes = this.dataTypeService.dataTypes;
   protected readonly tableName = new FormControl('', { nonNullable: true });
   protected readonly isNameEdited = signal(false);
   protected readonly schemeId = signal<number | null>(null);
   protected readonly tableId = signal<number | null>(null);
   protected readonly attributes = new FormArray<AttributeFormGroup>([]);
   protected readonly hasAttributeChanges = signal(false);
   protected readonly openedSettingsIndex = signal<number | null>(null);

   protected readonly stringify: TuiStringHandler<DataType> = type => type.name;

   public ngOnInit(): void {
      this.dataTypeService.loadDataTypes().subscribe(response => {
         if (response.status === 'ok') {
            this.reconcileAttributeTypes();
         }
      });

      this.activatedRoute.params
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe(params => {
            const schemeId = Number(this.activatedRoute.parent?.snapshot.params['id']);
            const tableId = Number(params['table-id']);

            if (Number.isNaN(schemeId) || Number.isNaN(tableId)) {
               this.alertService.showError('Не удалось определить параметры маршрута');
               return;
            }

            this.schemeId.set(schemeId);
            this.tableId.set(tableId);
            this.loadTable(tableId, schemeId);
         });
   }

   protected goBack() {
      if (this.hasAttributeChanges()) {
         this.alertService.confirmOperation(
            'Несохранённые изменения атрибутов будут потеряны. Всё равно хотите уйти?',
            this.navigateBack.bind(this)
         );
         return;
      }

      this.navigateBack();
   }

   protected navigateBack() {
      const schemeId = this.schemeId();

      if (schemeId == null) {
         this.router.navigate(['/schemes']);
         return;
      }

      this.router.navigate(['/schemes/edit', schemeId]);
   }

   protected startEditTableName() {
      this.isNameEdited.set(true);
      this.tableName.setValue(this.currentTable()?.name ?? '');
   }

   protected saveTableName() {
      const tableId = this.tableId();
      const newName = this.tableName.value.trim();

      if (tableId == null) {
         this.alertService.showError('Не удалось определить таблицу');
         return;
      }

      if (newName === '') {
         this.cancelEditTableName();
         return;
      }

      this.tableService.renameTable(tableId, newName).subscribe(result => {
         if (result.status === 'ok') {
            this.isNameEdited.set(false);
            return;
         }

         this.alertService.showError(result.error || 'Не удалось переименовать таблицу');
         this.cancelEditTableName();
      });
   }

   protected cancelEditTableName() {
      this.isNameEdited.set(false);
      this.tableName.setValue(this.currentTable()?.name ?? '');
   }

   protected confirmDeleteTable() {
      this.alertService.confirmOperation(
         'Вы уверены, что хотите удалить таблицу? Это действие необратимо',
         this.deleteTable.bind(this)
      );
   }

   protected addAttribute() {
      const type = this.getDefaultType();

      if (type == null) {
         this.alertService.showError('Сначала нужно загрузить список типов данных');
         return;
      }

      const form = this.buildAttributeForm({
         id: null,
         name: 'Новый атрибут',
         type,
         isPk: false,
         nullable: true,
         unique: false,
         size: this.getDefaultSize(type),
         isNew: true
      });

      this.attributes.push(form);
      form.markAsDirty();
      this.updateAttributeChangesState();
   }

   protected hasPendingChanges(form: AttributeFormGroup): boolean {
      return form.controls.isNew.value || form.dirty;
   }

   protected toggleFlag(form: AttributeFormGroup, controlName: 'nullable' | 'unique' | 'isPk') {
      const control = form.controls[controlName];
      control.setValue(!control.value);
      control.markAsDirty();
      this.updateAttributeChangesState();
   }

   protected isStringAttribute(form: AttributeFormGroup): boolean {
      return form.controls.type.value.categoryId === STRING_CATEGORY_ID;
   }

   protected setSettingsOpen(index: number, open: boolean) {
      this.openedSettingsIndex.set(open ? index : null);
   }

   protected saveAttributes() {
      this.saveAttributesAndThen();
   }

   protected saveAllAttributesAndGoBack() {
      if (!this.hasAttributeChanges()) {
         this.navigateBack();
         return;
      }

      this.saveAttributesAndThen(this.navigateBack.bind(this));
   }

   protected saveAttributesAndThen(next?: () => void) {
      const tableId = this.tableId();

      if (tableId == null) {
         this.alertService.showError('Не удалось определить таблицу');
         return;
      }

      const requests = this.attributes.controls.map(form => this.toSaveRequest(form));

      if (requests.some(request => request == null)) {
         return;
      }

      const newForms = this.attributes.controls.filter(form => form.controls.isNew.value || form.controls.id.value == null);
      const createRequests = newForms.map(form => this.tableService.createAttribute(tableId, this.toSaveRequest(form)!));
      const create$ = createRequests.length > 0 ? forkJoin(createRequests) : of([]);

      create$.subscribe(results => {
         const createdSuccessfully = results.every(result => result.status === 'ok' && result.data);

         if (!createdSuccessfully) {
            this.alertService.showError(this.getFirstError(results) || 'Не удалось создать атрибуты');
            return;
         }

         results.forEach((result, index) => {
            if (result.data) {
               this.applySavedAttribute(newForms[index], result.data, false);
            }
         });

         this.updateExistingAttributes(next);
      });
   }

   protected confirmDeleteAttribute(index: number) {
      const form = this.attributes.at(index);

      if (!form) {
         return;
      }

      const attributeId = form.controls.id.value;
      if (attributeId == null) {
         this.attributes.removeAt(index);
         this.updateAttributeChangesState();
         return;
      }

      this.alertService.confirmOperation(
         'Вы уверены, что хотите удалить атрибут? Это действие необратимо',
         () => this.deleteAttribute(index, attributeId)
      );
   }

   protected getAttributeTrack(index: number, form: AttributeFormGroup): string {
      const id = form.controls.id.value;
      return id == null ? `new-${index}` : `saved-${id}`;
   }

   protected selectInputText(event: FocusEvent) {
      const input = event.target as HTMLInputElement;
      input?.select();
   }

   private loadTable(tableId: number, schemeId: number) {
      this.tableService.loadTable(tableId, schemeId).subscribe(result => {
         if (result.status === 'ok' && result.data) {
            this.tableName.setValue(result.data.name);
            this.syncAttributes(result.data.attributes);
            return;
         }

         this.alertService.showError('Не удалось загрузить таблицу');
      });
   }

   private deleteTable() {
      const tableId = this.tableId();

      if (tableId == null) {
         this.alertService.showError('Не удалось определить таблицу');
         return;
      }

      this.tableService.deleteTable(tableId).subscribe(result => {
         if (result.status === 'ok') {
            this.navigateBack();
            return;
         }

         this.alertService.showError('Не удалось удалить таблицу');
      });
   }

   private deleteAttribute(index: number, attributeId: number) {
      this.tableService.deleteAttribute(attributeId).subscribe(result => {
         if (result.status === 'ok') {
            this.attributes.removeAt(index);
            this.updateAttributeChangesState();
            return;
         }

         this.alertService.showError('Не удалось удалить атрибут');
      });
   }

   private syncAttributes(attributes: TableAttribute[]) {
      this.attributes.clear();

      for (const attribute of attributes) {
         const form = this.buildAttributeForm({
            id: attribute.id,
            name: attribute.name,
            type: this.resolveDataType(attribute.typeId),
            isPk: attribute.isPk,
            nullable: attribute.nullable,
            unique: attribute.unique,
            size: attribute.size ?? this.getDefaultSize(this.resolveDataType(attribute.typeId)),
            isNew: false
         });

         this.attributes.push(form);
         form.markAsPristine();
      }

      this.updateAttributeChangesState();
   }

   private reconcileAttributeTypes() {
      const availableTypes = this.dataTypes();

      if (availableTypes.length === 0) {
         return;
      }

      for (const form of this.attributes.controls) {
         const currentType = form.controls.type.value;
         const actualType = availableTypes.find(type => type.id === currentType.id);

         if (!actualType) {
            continue;
         }

         form.controls.type.setValue(actualType, { emitEvent: false });
         this.ensureAttributeSize(form);

         const snapshot = this.attributeSnapshots.get(form);
         if (snapshot) {
            this.attributeSnapshots.set(form, { ...snapshot, type: actualType });
         }
      }
   }

   private buildAttributeForm(snapshot: AttributeSnapshot): AttributeFormGroup {
      const form = new FormGroup({
         id: new FormControl<number | null>(snapshot.id),
         name: new FormControl(snapshot.name, { nonNullable: true }),
         type: new FormControl(snapshot.type, { nonNullable: true }),
         isPk: new FormControl(snapshot.isPk, { nonNullable: true }),
         nullable: new FormControl(snapshot.nullable, { nonNullable: true }),
         unique: new FormControl(snapshot.unique, { nonNullable: true }),
         size: new FormControl(snapshot.size, { nonNullable: true }),
         isNew: new FormControl(snapshot.isNew, { nonNullable: true })
      });

      form.controls.type.valueChanges
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe(() => this.ensureAttributeSize(form));

      form.valueChanges
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe(() => this.updateAttributeChangesState());

      this.attributeSnapshots.set(form, { ...snapshot });

      return form;
   }

   private restoreAttributeForm(form: AttributeFormGroup) {
      const snapshot = this.attributeSnapshots.get(form);

      if (!snapshot) {
         return;
      }

      form.reset(snapshot, { emitEvent: false });
      form.markAsPristine();
      form.markAsUntouched();
      this.updateAttributeChangesState();
   }

   private applySavedAttribute(form: AttributeFormGroup, attribute: TableAttribute, isNew: boolean) {
      const snapshot: AttributeSnapshot = {
         id: attribute.id,
         name: attribute.name,
         type: this.resolveDataType(attribute.typeId),
         isPk: attribute.isPk,
         nullable: attribute.nullable,
         unique: attribute.unique,
         size: attribute.size ?? this.getDefaultSize(this.resolveDataType(attribute.typeId)),
         isNew
      };

      form.reset(snapshot, { emitEvent: false });
      form.markAsPristine();
      form.markAsUntouched();
      this.attributeSnapshots.set(form, snapshot);
      this.updateAttributeChangesState();
   }

   private toSaveRequest(form: AttributeFormGroup): SaveTableAttributeRequest | null {
      const name = form.controls.name.value.trim();
      const type = form.controls.type.value;

      form.controls.name.setValue(name);

      if (name === '') {
         this.alertService.showError('Имя атрибута не может быть пустым');
         return null;
      }

      if (!type?.id) {
         this.alertService.showError('Выберите тип данных атрибута');
         return null;
      }

      this.ensureAttributeSize(form);

      return {
         name,
         typeId: type.id,
         isPk: form.controls.isPk.value,
         nullable: form.controls.nullable.value,
         unique: form.controls.unique.value,
         size: this.isStringAttribute(form) ? form.controls.size.value : 0
      };
   }

   private toBatchSaveRequest(form: AttributeFormGroup): SaveTableAttributeBatchRequest | null {
      const id = form.controls.id.value;
      const payload = this.toSaveRequest(form);

      if (id == null || !payload) {
         return null;
      }

      return {
         id,
         ...payload
      };
   }

   private updateExistingAttributes(next?: () => void) {
      const payload = this.attributes.controls.map(form => this.toBatchSaveRequest(form));

      if (payload.some(request => request == null)) {
         return;
      }

      const batchPayload = payload.filter((request): request is SaveTableAttributeBatchRequest => request != null);

      this.tableService.updateAttributes(batchPayload).subscribe(result => {
         if (result.status === 'ok' && result.data) {
            const savedAttributes = result.data.length > 0
               ? result.data
               : batchPayload.map(attribute => ({
                  id: attribute.id,
                  name: attribute.name,
                  typeId: attribute.typeId,
                  isPk: attribute.isPk,
                  nullable: attribute.nullable,
                  unique: attribute.unique,
                  size: attribute.size
               }));

            for (const attribute of savedAttributes) {
               const form = this.attributes.controls.find(attributeForm => attributeForm.controls.id.value === attribute.id);

               if (form) {
                  this.applySavedAttribute(form, attribute, false);
               }
            }

            this.updateAttributeChangesState();
            next?.();
            return;
         }

         this.alertService.showError(result.error || 'Не удалось сохранить атрибуты');
      });
   }

   private getFirstError(results: Array<{ error?: string }>): string | null {
      return results.find(result => result.error)?.error ?? null;
   }

   private updateAttributeChangesState() {
      this.hasAttributeChanges.set(this.attributes.controls.some(form => this.hasPendingChanges(form)));
   }

   private ensureAttributeSize(form: AttributeFormGroup) {
      if (!this.isStringAttribute(form)) {
         return;
      }

      const size = form.controls.size.value;

      if (!Number.isFinite(size) || size <= 0) {
         form.controls.size.setValue(DEFAULT_STRING_SIZE);
      }
   }

   private getDefaultType(): DataType | null {
      return this.dataTypes()[0] ?? null;
   }

   private getDefaultSize(type: DataType): number {
      return type.categoryId === STRING_CATEGORY_ID ? DEFAULT_STRING_SIZE : 0;
   }

   private resolveDataType(typeId: number): DataType {
      const existingType = this.dataTypes().find(type => type.id === typeId);

      if (existingType) {
         return existingType;
      }

      return {
         id: typeId,
         name: `Type #${typeId}`,
         categoryId: 0,
         size: 0
      };
   }
}
