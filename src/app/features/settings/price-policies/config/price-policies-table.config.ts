import type { DataTableConfig } from '../../../../shared/table/table.types';
import { PaginationMeta } from '../../../../core/api/pagination.model';

import {
  formatPricePolicyPrice,
  formatPricePolicyScopeTarget,
  getPricePolicyScopeLabel,
  PRICE_POLICY_SCOPE_OPTIONS,
  PricePoliciesQuery,
  PricePolicy,
} from '../data-access/price-policies.models';

export function buildPricePoliciesTableConfig(
  query: PricePoliciesQuery,
  pagination: PaginationMeta,
  activeSavingId: string | null,
): DataTableConfig<PricePolicy> {
  return {
    trackBy: row => row.id,
    toolbar: {
    search: {
      placeholder: 'Buscar por nombre...',
      value: query.search ?? '',
    },
    filters: [
      {
        key: 'scopeType',
        label: 'Alcance',
        value: query.scopeType ?? null,
        options: [
          {
            label: 'Todos',
            value: null,
          },
          ...PRICE_POLICY_SCOPE_OPTIONS,
        ],
      },
      {
        key: 'active',
        label: 'Estado',
        value: query.active ?? null,
        options: [
          {
            label: 'Todos',
            value: null,
          },
          {
            label: 'Activas',
            value: true,
          },
          {
            label: 'Inactivas',
            value: false,
          },
        ],
      },
    ],
    },
    columns: [
      {
        key: 'name',
        label: 'Nombre',
        value: (row: PricePolicy) => row.name,
      },
      {
        key: 'scopeType',
        label: 'Alcance',
        value: (row: PricePolicy) => getPricePolicyScopeLabel(row.scopeType),
      },
      {
        key: 'target',
        label: 'Destino',
        value: (row: PricePolicy) => formatPricePolicyScopeTarget(row),
      },
      {
        key: 'price',
        label: 'Precio',
        value: (row: PricePolicy) => formatPricePolicyPrice(row),
      },
      {
        key: 'priority',
        label: 'Prioridad',
        value: (row: PricePolicy) => row.priority,
      },
      {
        key: 'active',
        label: 'Activa',
        type: 'boolean',
        value: (row: PricePolicy) => row.active,
      },
    ],
    actions: [
      {
        key: 'detail',
        label: 'Ver detalle',
        icon: 'visibility',
      },
      {
        key: 'edit',
        label: 'Editar',
        icon: 'edit',
      },
      {
        key: 'toggle-active',
        label: 'Activar/desactivar',
        icon: 'power_settings_new',
        disabled: () => activeSavingId !== null,
      },
    ],
    pagination: { length: pagination.total, pageIndex: Math.max(0, pagination.page - 1), pageSize: pagination.limit, pageSizeOptions: [10, 25, 50, 100], showFirstLastButtons: true },
    emptyTitle: 'No hay políticas de precio',
    emptyDescription: 'No se encontraron políticas con los filtros seleccionados.',
    emptyActionLabel: 'Nueva política',
  };
}
