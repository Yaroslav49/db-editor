import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TuiAutoFocus, TuiStringHandler, TuiStringMatcher } from '@taiga-ui/cdk';
import { TuiButton, TuiIcon, TuiLabel } from '@taiga-ui/core';
import { TuiTextfield } from '@taiga-ui/core/components/textfield';
import { TuiChevron, TuiChip, TuiComboBox, TuiDataListWrapper, TuiFilterByInputPipe, TuiSelect } from '@taiga-ui/kit';
import { AlertService } from '../../services/alert-service/alert.service';
import { RelationshipService } from '../../services/relationships/relationship.service';
import { TableService } from '../../services/tables/table.service';
import { RelationshipDetails } from '../../shared/model/relationships/relationship-details.model';
import { SaveRelationshipRequest } from '../../shared/model/relationships/save-relationship-request.model';
import { TableAttribute } from '../../shared/model/tables/table-attribute.model';
import { Table } from '../../shared/model/tables/table.model';

interface RelationshipOption {
   id: number;
   value: string;
   label: string;
}

const CARDINALITY_OPTIONS: RelationshipOption[] = [
   { id: 1, value: 'ONE_TO_ONE', label: 'Один к одному' },
   { id: 2, value: 'ONE_TO_MANY', label: 'Один ко многим' },
];

const ACTION_OPTIONS: RelationshipOption[] = [
   { id: 1, value: 'NO_ACTION', label: 'NO_ACTION' },
   { id: 2, value: 'CASCADE', label: 'CASCADE' },
   { id: 3, value: 'SET_NULL', label: 'SET_NULL' },
   { id: 4, value: 'RESTRICT', label: 'RESTRICT' },
];

@Component({
   selector: 'app-relation-page',
   imports: [
      FormsModule,
      ReactiveFormsModule,
      TuiButton,
      TuiIcon,
      TuiAutoFocus,
      TuiTextfield,
      TuiSelect,
      TuiComboBox,
      TuiChevron,
      TuiDataListWrapper,
      TuiFilterByInputPipe,
      TuiChip,
      TuiLabel,
   ],
   templateUrl: './relation-page.component.html',
   styleUrl: './relation-page.component.css',
   changeDetection: ChangeDetectionStrategy.OnPush
})
export class RelationPageComponent implements OnInit {
   private readonly activatedRoute = inject(ActivatedRoute);
   private readonly router = inject(Router);
   private readonly destroyRef = inject(DestroyRef);
   private readonly relationshipService = inject(RelationshipService);
   private readonly tableService = inject(TableService);
   private readonly alertService = inject(AlertService);

   protected readonly currentRelationship = this.relationshipService.currentRelationship;
   protected readonly tables = this.tableService.tables;
   protected readonly schemeId = signal<number | null>(null);
   protected readonly relationshipId = signal<number | null>(null);
   protected readonly isNameEdited = signal(false);
   protected readonly isCreateMode = signal(false);
   protected readonly mainTableAttributes = signal<TableAttribute[]>([]);
   protected readonly subTableAttributes = signal<TableAttribute[]>([]);
   protected readonly cardinalityOptions = CARDINALITY_OPTIONS;
   protected readonly actionOptions = ACTION_OPTIONS;

   protected relationshipNameDraft = 'Новое отношение';
   protected selectedOnUpdateOption = ACTION_OPTIONS[0];
   protected selectedOnDeleteOption = ACTION_OPTIONS[0];
   protected readonly relationForm = new FormGroup({
      mainTable: new FormControl<Table | null>(null, Validators.required),
      subTable: new FormControl<Table | null>(null, Validators.required),
      mainAttributeInput: new FormControl<TableAttribute | string | null>(null),
      subAttributeInput: new FormControl<TableAttribute | string | null>(null),
      mainAttributes: new FormControl<TableAttribute[]>([], {
         nonNullable: true,
         validators: Validators.required
      }),
      subAttributes: new FormControl<TableAttribute[]>([], {
         nonNullable: true,
         validators: Validators.required
      }),
      cardinality: new FormControl<RelationshipOption | null>(null, Validators.required),
   });

   protected readonly stringifyTable: TuiStringHandler<Table> = table => table?.name ?? '';
   protected readonly stringifyAttribute: TuiStringHandler<TableAttribute> = attribute => attribute?.name ?? '';
   protected readonly stringifyOption: TuiStringHandler<RelationshipOption> = option => option?.label ?? '';
   protected readonly attributeMatcher: TuiStringMatcher<TableAttribute> = (attribute, search) =>
      attribute.name.toLowerCase().includes(search.trim().toLowerCase());
   protected readonly attributeSelectionMatcher: TuiStringMatcher<TableAttribute> = (attribute, search, stringify) =>
      search.trim().length > 0 && stringify(attribute).toLowerCase() === search.trim().toLowerCase();

   public ngOnInit(): void {
      this.watchRelationForm();
      this.watchAttributeComboboxes();

      this.activatedRoute.params
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe(params => {
            const schemeId = Number(this.activatedRoute.parent?.snapshot.params['id']);
            const relationIdParam = params['relation-id'];

            if (Number.isNaN(schemeId)) {
               this.alertService.showError('Не удалось определить параметры маршрута');
               return;
            }

            this.schemeId.set(schemeId);
            this.loadTables(schemeId);

            if (relationIdParam == null) {
               this.prepareCreateMode();
               return;
            }

            const relationshipId = Number(relationIdParam);
            if (Number.isNaN(relationshipId)) {
               this.alertService.showError('Не удалось определить параметры маршрута');
               return;
            }

            this.isCreateMode.set(false);
            this.relationshipId.set(relationshipId);
            this.loadRelationship(relationshipId, schemeId);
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

   protected startEditRelationshipName() {
      this.isNameEdited.set(true);
      this.relationshipNameDraft = this.displayRelationshipName();
   }

   protected saveRelationshipName() {
      const relationshipId = this.relationshipId();
      const newName = this.relationshipNameDraft.trim();

      if (newName === '') {
         this.cancelEditRelationshipName();
         return;
      }

      if (relationshipId == null || this.isCreateMode()) {
         this.relationshipNameDraft = newName;
         this.isNameEdited.set(false);
         return;
      }

      this.relationshipService.renameRelationship(relationshipId, newName).subscribe(result => {
         if (result.status === 'ok') {
            this.isNameEdited.set(false);
            return;
         }

         this.alertService.showError('Не удалось переименовать отношение');
         this.cancelEditRelationshipName();
      });
   }

   protected cancelEditRelationshipName() {
      this.isNameEdited.set(false);
      this.relationshipNameDraft = this.displayRelationshipName();
   }

   protected confirmDeleteRelationship() {
      if (this.isCreateMode()) {
         return;
      }

      this.alertService.confirmOperation(
         'Вы уверены, что хотите удалить отношение? Это действие необратимо',
         this.deleteRelationship.bind(this)
      );
   }

   protected removeMainAttribute(attributeId: number) {
      this.updateMainAttributesControl(
         this.relationForm.controls.mainAttributes.value.filter(attribute => attribute.id !== attributeId),
         true
      );
   }

   protected removeSubAttribute(attributeId: number) {
      this.updateSubAttributesControl(
         this.relationForm.controls.subAttributes.value.filter(attribute => attribute.id !== attributeId),
         true
      );
   }

   protected getMainAttributes(): TableAttribute[] {
      return this.relationForm.controls.mainAttributes.value;
   }

   protected getSubAttributes(): TableAttribute[] {
      return this.relationForm.controls.subAttributes.value;
   }

   protected getSelectedCardinality(): RelationshipOption {
      return this.relationForm.controls.cardinality.value ?? CARDINALITY_OPTIONS[1];
   }

   private onMainTableChange(table: Table | null) {
      this.updateMainAttributesControl([], true);
      this.resetMainAttributeControl();
      this.mainTableAttributes.set([]);

      if (table) {
         this.loadTableAttributes(table.id, 'main');
      }
   }

   private onSubTableChange(table: Table | null) {
      this.updateSubAttributesControl([], true);
      this.resetSubAttributeControl();
      this.subTableAttributes.set([]);

      if (table) {
         this.loadTableAttributes(table.id, 'sub');
      }
   }

   protected saveRelationship() {
      const schemeId = this.schemeId();
      const relationshipId = this.relationshipId();

      if (this.relationForm.invalid) {
         this.relationForm.markAllAsTouched();
         return;
      }

      const payload = this.toSaveRequest();

      if (schemeId == null || !payload) {
         return;
      }

      if (this.isCreateMode() || relationshipId == null) {
         this.relationshipService.createRelationship(schemeId, payload).subscribe(result => {
            if (result.status === 'ok') {
               this.goBack();
               return;
            }

            this.alertService.showError(result.error || 'Не удалось создать отношение');
         });
         return;
      }

      this.relationshipService.updateRelationship(relationshipId, schemeId, payload).subscribe(result => {
         if (result.status === 'ok' && result.data) {
            this.applyRelationship(result.data);
            this.goBack();
            return;
         }

         this.alertService.showError(result.error || 'Не удалось сохранить отношение');
      });
   }

   protected selectInputText(event: FocusEvent) {
      const input = event.target as HTMLInputElement;
      input?.select();
   }

   protected displayRelationshipName(): string {
      return this.isCreateMode()
         ? this.relationshipNameDraft
         : this.currentRelationship()?.name ?? this.relationshipNameDraft;
   }

   private prepareCreateMode() {
      this.isCreateMode.set(true);
      this.relationshipId.set(null);
      this.relationshipService.clearCurrentRelationship();
      this.relationshipNameDraft = 'Новое отношение';
      this.selectedOnDeleteOption = ACTION_OPTIONS[0];
      this.selectedOnUpdateOption = ACTION_OPTIONS[0];
      this.relationForm.reset({
         mainTable: null,
         subTable: null,
         mainAttributeInput: null,
         subAttributeInput: null,
         mainAttributes: [],
         subAttributes: [],
         cardinality: null,
      }, { emitEvent: false });
      this.mainTableAttributes.set([]);
      this.subTableAttributes.set([]);
   }

   private loadTables(schemeId: number) {
      this.tableService.loadSchemeTables(schemeId).subscribe(result => {
         if (result.status === 'ok') {
            if (!this.isCreateMode() && this.currentRelationship()) {
               this.applyRelationship(this.currentRelationship()!);
            }
            return;
         }

         this.alertService.showError('Не удалось загрузить таблицы');
      });
   }

   private loadRelationship(relationshipId: number, schemeId: number) {
      this.relationshipService.loadRelationship(relationshipId, schemeId).subscribe(result => {
         if (result.status === 'ok' && result.data) {
            this.applyRelationship(result.data);
            return;
         }

         this.alertService.showError('Не удалось загрузить отношение');
      });
   }

   private loadTableAttributes(tableId: number, target: 'main' | 'sub') {
      const schemeId = this.schemeId();

      if (schemeId == null) {
         this.alertService.showError('Не удалось определить схему');
         return;
      }

      this.tableService.loadTable(tableId, schemeId).subscribe(result => {
         if (result.status === 'ok' && result.data) {
            if (target === 'main') {
               this.mainTableAttributes.set(result.data.attributes);
               this.updateMainAttributesControl(
                  this.resolveSelectedAttributes(this.relationForm.controls.mainAttributes.value, result.data.attributes)
               );
               return;
            }

            this.subTableAttributes.set(result.data.attributes);
            this.updateSubAttributesControl(
               this.resolveSelectedAttributes(this.relationForm.controls.subAttributes.value, result.data.attributes)
            );
            return;
         }

         this.alertService.showError('Не удалось загрузить атрибуты таблицы');
      });
   }

   private applyRelationship(relationship: RelationshipDetails) {
      const cardinality = this.findOption(CARDINALITY_OPTIONS, relationship.cardinality?.id) ?? CARDINALITY_OPTIONS[1];
      const mainTable = this.findTable(relationship.mainTable.id) ?? relationship.mainTable;
      const subTable = this.findTable(relationship.subTable.id) ?? relationship.subTable;
      const mainAttributes = relationship.attributes.main.map(attribute => ({ ...attribute, typeId: 0, isPk: false, nullable: false, unique: false, size: 0 }));
      const subAttributes = relationship.attributes.slaves.map(attribute => ({ ...attribute, typeId: 0, isPk: false, nullable: false, unique: false, size: 0 }));

      this.relationshipNameDraft = relationship.name;
      this.selectedOnDeleteOption = this.findOption(ACTION_OPTIONS, relationship.onDeleteOption?.id) ?? ACTION_OPTIONS[0];
      this.selectedOnUpdateOption = this.findOption(ACTION_OPTIONS, relationship.onUpdateOption?.id) ?? ACTION_OPTIONS[0];
      this.relationForm.patchValue({
         mainTable,
         subTable,
         mainAttributeInput: null,
         subAttributeInput: null,
         mainAttributes,
         subAttributes,
         cardinality,
      }, { emitEvent: false });
      this.relationForm.markAsUntouched();

      this.loadTableAttributes(relationship.mainTable.id, 'main');
      this.loadTableAttributes(relationship.subTable.id, 'sub');
   }

   private toSaveRequest(): SaveRelationshipRequest | null {
      const name = this.relationshipNameDraft.trim() || this.currentRelationship()?.name?.trim();
      const mainTable = this.relationForm.controls.mainTable.value;
      const subTable = this.relationForm.controls.subTable.value;
      const cardinality = this.getSelectedCardinality();
      const mainAttributes = this.relationForm.controls.mainAttributes.value;
      const subAttributes = this.relationForm.controls.subAttributes.value;

      if (!name) {
         this.alertService.showError('Имя отношения не может быть пустым');
         return null;
      }

      if (!mainTable || !subTable) {
         this.alertService.showError('Выберите таблицы отношения');
         return null;
      }

      return {
         name,
         mainTableId: mainTable.id,
         subTableId: subTable.id,
         cardinalityId: cardinality.id,
         onDeleteOptionId: this.selectedOnDeleteOption.id,
         onUpdateOptionId: this.selectedOnUpdateOption.id,
         attributes: {
            main: mainAttributes.map(attribute => attribute.id),
            slaves: subAttributes.map(attribute => attribute.id)
         }
      };
   }

   private deleteRelationship() {
      const relationshipId = this.relationshipId();

      if (relationshipId == null) {
         this.alertService.showError('Не удалось определить отношение');
         return;
      }

      this.relationshipService.deleteRelationship(relationshipId).subscribe(result => {
         if (result.status === 'ok') {
            this.goBack();
            return;
         }

         this.alertService.showError('Не удалось удалить отношение');
      });
   }

   private addMainAttribute(attribute: TableAttribute) {
      const attributes = this.relationForm.controls.mainAttributes.value;

      if (!attributes.some(item => item.id === attribute.id)) {
         this.updateMainAttributesControl([...attributes, attribute], true);
      }

      this.resetMainAttributeControl();
   }

   private addSubAttribute(attribute: TableAttribute) {
      const attributes = this.relationForm.controls.subAttributes.value;

      if (!attributes.some(item => item.id === attribute.id)) {
         this.updateSubAttributesControl([...attributes, attribute], true);
      }

      this.resetSubAttributeControl();
   }

   private updateMainAttributesControl(attributes: TableAttribute[], markAsTouched = false) {
      this.relationForm.controls.mainAttributes.setValue(attributes);

      if (markAsTouched) {
         this.relationForm.controls.mainAttributes.markAsTouched();
      }
   }

   private updateSubAttributesControl(attributes: TableAttribute[], markAsTouched = false) {
      this.relationForm.controls.subAttributes.setValue(attributes);

      if (markAsTouched) {
         this.relationForm.controls.subAttributes.markAsTouched();
      }
   }

   private watchRelationForm() {
      this.relationForm.controls.mainTable.valueChanges
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe(table => this.onMainTableChange(table));

      this.relationForm.controls.subTable.valueChanges
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe(table => this.onSubTableChange(table));
   }

   private watchAttributeComboboxes() {
      this.relationForm.controls.mainAttributeInput.valueChanges
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe(value => {
            if (this.isTableAttribute(value)) {
               this.addMainAttribute(value);
            }
         });

      this.relationForm.controls.subAttributeInput.valueChanges
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe(value => {
            if (this.isTableAttribute(value)) {
               this.addSubAttribute(value);
            }
         });
   }

   private resetMainAttributeControl() {
      this.relationForm.controls.mainAttributeInput.reset(null, { emitEvent: false });
   }

   private resetSubAttributeControl() {
      this.relationForm.controls.subAttributeInput.reset(null, { emitEvent: false });
   }

   private isTableAttribute(attribute: TableAttribute | string | null): attribute is TableAttribute {
      return typeof attribute === 'object' && attribute !== null && 'id' in attribute;
   }

   private findTable(tableId: number): Table | null {
      return this.tables().find(table => table.id === tableId) ?? null;
   }

   private findOption(options: RelationshipOption[], optionId: number | null | undefined): RelationshipOption | null {
      return options.find(option => option.id === optionId) ?? null;
   }

   private resolveSelectedAttributes(selected: TableAttribute[], available: TableAttribute[]): TableAttribute[] {
      return selected.map(attribute =>
         available.find(availableAttribute => availableAttribute.id === attribute.id) ?? attribute
      );
   }
}
