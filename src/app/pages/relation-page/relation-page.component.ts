import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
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
   protected selectedMainTable: Table | null = null;
   protected selectedSubTable: Table | null = null;
   protected selectedCardinality = CARDINALITY_OPTIONS[1];
   protected selectedOnUpdateOption = ACTION_OPTIONS[0];
   protected selectedOnDeleteOption = ACTION_OPTIONS[0];
   protected readonly mainAttributeControl = new FormControl<TableAttribute | string | null>(null);
   protected readonly subAttributeControl = new FormControl<TableAttribute | string | null>(null);
   protected selectedMainAttributes: TableAttribute[] = [];
   protected selectedSubAttributes: TableAttribute[] = [];

   protected readonly stringifyTable: TuiStringHandler<Table> = table => table?.name ?? '';
   protected readonly stringifyAttribute: TuiStringHandler<TableAttribute> = attribute => attribute?.name ?? '';
   protected readonly stringifyOption: TuiStringHandler<RelationshipOption> = option => option?.label ?? '';
   protected readonly attributeMatcher: TuiStringMatcher<TableAttribute> = (attribute, search) =>
      attribute.name.toLowerCase().includes(search.trim().toLowerCase());
   protected readonly attributeSelectionMatcher: TuiStringMatcher<TableAttribute> = (attribute, search, stringify) =>
      search.trim().length > 0 && stringify(attribute).toLowerCase() === search.trim().toLowerCase();

   public ngOnInit(): void {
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

   protected onMainTableChange(table: Table | null) {
      this.selectedMainTable = table;
      this.selectedMainAttributes = [];
      this.resetMainAttributeControl();
      this.mainTableAttributes.set([]);

      if (table) {
         this.loadTableAttributes(table.id, 'main');
      }
   }

   protected onSubTableChange(table: Table | null) {
      this.selectedSubTable = table;
      this.selectedSubAttributes = [];
      this.resetSubAttributeControl();
      this.subTableAttributes.set([]);

      if (table) {
         this.loadTableAttributes(table.id, 'sub');
      }
   }

   protected removeMainAttribute(attributeId: number) {
      this.selectedMainAttributes = this.selectedMainAttributes.filter(attribute => attribute.id !== attributeId);
   }

   protected removeSubAttribute(attributeId: number) {
      this.selectedSubAttributes = this.selectedSubAttributes.filter(attribute => attribute.id !== attributeId);
   }

   protected saveRelationship() {
      const schemeId = this.schemeId();
      const relationshipId = this.relationshipId();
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

            this.alertService.showError('Не удалось создать отношение');
         });
         return;
      }

      this.relationshipService.updateRelationship(relationshipId, schemeId, payload).subscribe(result => {
         if (result.status === 'ok' && result.data) {
            this.applyRelationship(result.data);
            this.goBack();
            return;
         }

         this.alertService.showError('Не удалось сохранить отношение');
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
      this.selectedCardinality = CARDINALITY_OPTIONS[1];
      this.selectedOnDeleteOption = ACTION_OPTIONS[0];
      this.selectedOnUpdateOption = ACTION_OPTIONS[0];
      this.selectedMainAttributes = [];
      this.selectedSubAttributes = [];
      this.resetMainAttributeControl();
      this.resetSubAttributeControl();
      this.selectedMainTable = null;
      this.selectedSubTable = null;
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
               this.selectedMainAttributes = this.resolveSelectedAttributes(this.selectedMainAttributes, result.data.attributes);
               return;
            }

            this.subTableAttributes.set(result.data.attributes);
            this.selectedSubAttributes = this.resolveSelectedAttributes(this.selectedSubAttributes, result.data.attributes);
            return;
         }

         this.alertService.showError('Не удалось загрузить атрибуты таблицы');
      });
   }

   private applyRelationship(relationship: RelationshipDetails) {
      this.relationshipNameDraft = relationship.name;
      this.selectedCardinality = this.findOption(CARDINALITY_OPTIONS, relationship.cardinality?.id) ?? CARDINALITY_OPTIONS[1];
      this.selectedOnDeleteOption = this.findOption(ACTION_OPTIONS, relationship.onDeleteOption?.id) ?? ACTION_OPTIONS[0];
      this.selectedOnUpdateOption = this.findOption(ACTION_OPTIONS, relationship.onUpdateOption?.id) ?? ACTION_OPTIONS[0];
      this.selectedMainTable = this.findTable(relationship.mainTable.id) ?? relationship.mainTable;
      this.selectedSubTable = this.findTable(relationship.subTable.id) ?? relationship.subTable;
      this.selectedMainAttributes = relationship.attributes.main.map(attribute => ({ ...attribute, typeId: 0, isPk: false, nullable: false, unique: false, size: 0 }));
      this.selectedSubAttributes = relationship.attributes.slaves.map(attribute => ({ ...attribute, typeId: 0, isPk: false, nullable: false, unique: false, size: 0 }));
      this.resetMainAttributeControl();
      this.resetSubAttributeControl();

      this.loadTableAttributes(relationship.mainTable.id, 'main');
      this.loadTableAttributes(relationship.subTable.id, 'sub');
   }

   private toSaveRequest(): SaveRelationshipRequest | null {
      const name = this.relationshipNameDraft.trim() || this.currentRelationship()?.name?.trim();

      if (!name) {
         this.alertService.showError('Имя отношения не может быть пустым');
         return null;
      }

      if (!this.selectedMainTable || !this.selectedSubTable) {
         this.alertService.showError('Выберите таблицы отношения');
         return null;
      }

      return {
         name,
         mainTableId: this.selectedMainTable.id,
         subTableId: this.selectedSubTable.id,
         cardinalityId: this.selectedCardinality.id,
         onDeleteOptionId: this.selectedOnDeleteOption.id,
         onUpdateOptionId: this.selectedOnUpdateOption.id,
         attributes: {
            main: this.selectedMainAttributes.map(attribute => attribute.id),
            slaves: this.selectedSubAttributes.map(attribute => attribute.id)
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
      if (!this.selectedMainAttributes.some(item => item.id === attribute.id)) {
         this.selectedMainAttributes = [...this.selectedMainAttributes, attribute];
      }

      this.resetMainAttributeControl();
   }

   private addSubAttribute(attribute: TableAttribute) {
      if (!this.selectedSubAttributes.some(item => item.id === attribute.id)) {
         this.selectedSubAttributes = [...this.selectedSubAttributes, attribute];
      }

      this.resetSubAttributeControl();
   }

   private watchAttributeComboboxes() {
      this.mainAttributeControl.valueChanges
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe(value => {
            if (this.isTableAttribute(value)) {
               this.addMainAttribute(value);
            }
         });

      this.subAttributeControl.valueChanges
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe(value => {
            if (this.isTableAttribute(value)) {
               this.addSubAttribute(value);
            }
         });
   }

   private resetMainAttributeControl() {
      this.mainAttributeControl.reset(null, { emitEvent: false });
   }

   private resetSubAttributeControl() {
      this.subAttributeControl.reset(null, { emitEvent: false });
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
