import { signal } from '@angular/core';
import { AccountType } from '@domain/models/account';
import { DetectedMapping } from '@domain/models/column-mapping';
import { ColumnRole } from '@domain/models/column-role';
import { MappingRule } from '@domain/models/mapping-rule';
import { MappingRuleRepository } from '@domain/repositories/mapping-rule.repository';
import { PersistMappingCorrectionUseCase } from '@application/use-cases/persist-mapping-correction.use-case';
import { ColumnClassifierService } from '@application/services/column-classifier.service';
import { detectColumnMapping } from '../../../../domain/services/column-detection-engine';
import { columnRolesToMapping, mappingToColumnRoles } from './import-assistant-engine';

export interface ImportColumnMappingDependencies {
  readonly accountType: () => AccountType;
  readonly mappingRuleRepository: MappingRuleRepository | null;
  readonly persistMappingCorrection: PersistMappingCorrectionUseCase;
  readonly columnClassifierService: ColumnClassifierService;
}

export class ImportColumnMapping {
  public readonly columnMappings = signal<ColumnRole[]>([]);
  public readonly detectedMapping = signal<DetectedMapping>({});
  public readonly showMapperManually = signal<boolean>(false);
  private mappingRules: readonly MappingRule[] = [];

  public constructor(private readonly dependencies: ImportColumnMappingDependencies) {}

  public reset(): void {
    this.detectedMapping.set({});
    this.showMapperManually.set(false);
    this.mappingRules = [];

    if (this.dependencies.mappingRuleRepository) {
      this.dependencies.mappingRuleRepository.getAll().then(rules => { this.mappingRules = rules; });
    }
  }

  public autoDetect(headers: string[], sampleRows: string[][]): void {
    const detected = detectColumnMapping(
      headers,
      sampleRows,
      this.dependencies.accountType(),
      this.mappingRules,
      this.dependencies.columnClassifierService.getWeights()
    );
    this.detectedMapping.set(detected);
    this.columnMappings.set(mappingToColumnRoles(headers.length, detected));
  }

  public learnCorrection(rawRows: readonly string[][]): void {
    const headers = rawRows[0];
    if (headers && headers.length > 0) {
      const sampleRows = rawRows.slice(1);
      const mapping = columnRolesToMapping(this.columnMappings());
      void this.dependencies.persistMappingCorrection.execute(headers, mapping, sampleRows);
      this.dependencies.columnClassifierService.learn(headers, sampleRows, mapping);
    }
  }

  public reassignRole(colIndex: number, newRole: ColumnRole): void {
    let current = [...this.columnMappings()];
    if (newRole !== 'skip') {
      current = current.map((role, idx) => idx === colIndex ? newRole : (role === newRole ? 'skip' : role));
    } else {
      current[colIndex] = 'skip';
    }
    this.columnMappings.set(current);
  }
}
