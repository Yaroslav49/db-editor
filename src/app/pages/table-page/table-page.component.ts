import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TuiAutoFocus, TuiStringHandler } from '@taiga-ui/cdk';
import { TuiButton, TuiHint, TuiIcon } from '@taiga-ui/core';
import { TuiTextfield } from '@taiga-ui/core/components/textfield';
import { TuiSelect } from '@taiga-ui/kit/components/select';
import { AlertService } from '../../services/alert-service/alert.service';
import { DataTypeService } from '../../services/data-types/data-type.service';
import { TableService } from '../../services/tables/table.service';
import { SaveTableAttributeRequest } from '../../shared/model/tables/save-table-attribute-request.model';
import { TableAttribute } from '../../shared/model/tables/table-attribute.model';
import { TuiChevron, TuiDataListWrapper } from "@taiga-ui/kit";
import { DataType } from '../../shared/model/data-types/data-type.model';

interface AttributeSnapshot {
   id: number | null;
   name: string;
   typeId: number;
   isPk: boolean;
   nullable: boolean;
   unique: boolean;
   isNew: boolean;
}

type AttributeFormGroup = FormGroup<{
   id: FormControl<number | null>;
   name: FormControl<string>;
   type: FormControl<DataType>;
   isPk: FormControl<boolean>;
   nullable: FormControl<boolean>;
   unique: FormControl<boolean>;
   isNew: FormControl<boolean>;
}>;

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

   public ngOnInit(): void {
      this.dataTypeService.updateDataTypes();

      this.activatedRoute.params
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe(params => {
            const schemeId = Number(params['scheme-id']);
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

         this.alertService.showError('Не удалось переименовать таблицу');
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
      const typeId = this.getDefaultTypeId();

      if (typeId == null) {
         this.alertService.showError('Сначала нужно загрузить список типов данных');
         return;
      }

      const form = this.buildAttributeForm({
         id: null,
         name: 'Новый атрибут',
         typeId,
         isPk: false,
         nullable: true,
         unique: false,
         isNew: true
      });

      this.attributes.push(form);
      form.markAsDirty();
   }

   protected hasPendingChanges(form: AttributeFormGroup): boolean {
      return form.controls.isNew.value || form.dirty;
   }

   protected toggleFlag(form: AttributeFormGroup, controlName: 'nullable' | 'unique' | 'isPk') {
      const control = form.controls[controlName];
      control.setValue(!control.value);
      control.markAsDirty();
   }

   protected saveAttribute(index: number) {
      const tableId = this.tableId();
      const form = this.attributes.at(index);

      if (!form || tableId == null) {
         this.alertService.showError('Не удалось сохранить атрибут');
         return;
      }

      const payload = this.toSaveRequest(form);

      if (payload.name === '') {
         this.alertService.showError('Имя атрибута не может быть пустым');
         return;
      }

      if (!payload.typeId) {
         this.alertService.showError('Выберите тип данных атрибута');
         return;
      }

      if (form.controls.isNew.value || form.controls.id.value == null) {
         this.tableService.createAttribute(tableId, payload).subscribe(result => {
            if (result.status === 'ok' && result.data) {
               this.applySavedAttribute(form, result.data, false);
               return;
            }

            this.alertService.showError('Не удалось создать атрибут');
         });
         return;
      }

      const attributeId = form.controls.id.value;
      this.tableService.updateAttribute(attributeId, payload).subscribe(result => {
         if (result.status === 'ok' && result.data) {
            this.applySavedAttribute(form, result.data, false);
            return;
         }

         this.alertService.showError('Не удалось обновить атрибут');
      });
   }

   protected cancelAttributeEdit(index: number) {
      const form = this.attributes.at(index);

      if (!form) {
         return;
      }

      if (form.controls.isNew.value && form.controls.id.value == null) {
         this.attributes.removeAt(index);
         return;
      }

      this.restoreAttributeForm(form);
   }

   protected confirmDeleteAttribute(index: number) {
      const form = this.attributes.at(index);

      if (!form) {
         return;
      }

      const attributeId = form.controls.id.value;
      if (attributeId == null) {
         this.attributes.removeAt(index);
         return;
      }

      this.alertService.confirmOperation(
         'Вы уверены, что хотите удалить атрибут? Это действие необратимо',
         () => this.deleteAttribute(index, attributeId)
      );
   }

   protected stringify: TuiStringHandler<DataType> = (type) => type.name;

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
            this.goBack();
            return;
         }

         this.alertService.showError('Не удалось удалить таблицу');
      });
   }

   private deleteAttribute(index: number, attributeId: number) {
      this.tableService.deleteAttribute(attributeId).subscribe(result => {
         if (result.status === 'ok') {
            this.attributes.removeAt(index);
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
            typeId: attribute.typeId,
            isPk: attribute.isPk,
            nullable: attribute.nullable,
            unique: attribute.unique,
            isNew: false
         });

         this.attributes.push(form);
         form.markAsPristine();
      }
   }

   private buildAttributeForm(snapshot: AttributeSnapshot): AttributeFormGroup {
      const form = new FormGroup({
         id: new FormControl<number | null>(snapshot.id),
         name: new FormControl(snapshot.name, { nonNullable: true }),
         type: new FormControl(
            {
               id: snapshot.typeId, name: "хуй"
            } as DataType, { nonNullable: true }
         ),
         isPk: new FormControl(snapshot.isPk, { nonNullable: true }),
         nullable: new FormControl(snapshot.nullable, { nonNullable: true }),
         unique: new FormControl(snapshot.unique, { nonNullable: true }),
         isNew: new FormControl(snapshot.isNew, { nonNullable: true })
      });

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
   }

   private applySavedAttribute(form: AttributeFormGroup, attribute: TableAttribute, isNew: boolean) {
      const snapshot: AttributeSnapshot = {
         id: attribute.id,
         name: attribute.name,
         typeId: attribute.typeId,
         isPk: attribute.isPk,
         nullable: attribute.nullable,
         unique: attribute.unique,
         isNew
      };

      form.reset(snapshot, { emitEvent: false });
      form.markAsPristine();
      form.markAsUntouched();
      this.attributeSnapshots.set(form, snapshot);
   }

   private toSaveRequest(form: AttributeFormGroup): SaveTableAttributeRequest {
      const name = form.controls.name.value.trim();

      form.controls.name.setValue(name);

      return {
         name,
         typeId: form.controls.type.value.id,
         isPk: form.controls.isPk.value,
         nullable: form.controls.nullable.value,
         unique: form.controls.unique.value
      };
   }

   private getDefaultTypeId(): number | null {
      const type = this.dataTypes()[0];
      return type?.id ?? null;
   }
}
