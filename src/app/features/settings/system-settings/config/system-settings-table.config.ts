import type { DataTableConfig } from '../../../../shared/table/table.types';
import { PaginationMeta } from '../../../../core/api/pagination.model';

import {
  formatSystemSettingValue,
  getSystemSettingGroupLabel,
  getSystemSettingValueTypeLabel,
  SYSTEM_SETTING_GROUP_OPTIONS,
  SystemSetting,
  SystemSettingsQuery,
} from '../data-access/system-settings.models';

/** Build the actual shared table contract with search, filters and server pagination. */
export function buildSystemSettingsTableConfig(
  query: SystemSettingsQuery,
  pagination: PaginationMeta,
  activeSavingKey: string | null,
): DataTableConfig<SystemSetting> {
  return {
    trackBy: (row) => row.key,
    toolbar: {
    search: {
      placeholder: 'Buscar por clave o descripción...',
      value: query.search ?? '',
    },
    filters: [
      {
        key: 'group',
        label: 'Grupo',
        value: query.group ?? null,
        options: [
          {
            label: 'Todos',
            value: null,
          },
          ...SYSTEM_SETTING_GROUP_OPTIONS,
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
            label: 'Activos',
            value: true,
          },
          {
            label: 'Inactivos',
            value: false,
          },
        ],
      },
      {
        key: 'isPublic',
        label: 'Visibilidad',
        value: query.isPublic ?? null,
        options: [
          {
            label: 'Todas',
            value: null,
          },
          {
            label: 'Públicas',
            value: true,
          },
          {
            label: 'Privadas',
            value: false,
          },
        ],
      },
    ],
    },
    columns: [
      {
        key: 'key',
        label: 'Clave',
        value: (row: SystemSetting) => row.key,
      },
      {
        key: 'group',
        label: 'Grupo',
        value: (row: SystemSetting) => getSystemSettingGroupLabel(row.group),
      },
      {
        key: 'valueType',
        label: 'Tipo',
        value: (row: SystemSetting) =>
          getSystemSettingValueTypeLabel(row.valueType),
      },
      {
        key: 'value',
        label: 'Valor',
        value: (row: SystemSetting) => formatSystemSettingValue(row),
      },
      {
        key: 'active',
        label: 'Activo',
        type: 'boolean',
        value: (row: SystemSetting) => row.active,
      },
      {
        key: 'isPublic',
        label: 'Público',
        type: 'boolean',
        value: (row: SystemSetting) => row.isPublic,
      },
      {
        key: 'isSecret',
        label: 'Secreto',
        type: 'boolean',
        value: (row: SystemSetting) => row.isSecret,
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
        disabled: () => activeSavingKey !== null,
      },
    ],
    pagination: { length: pagination.total, pageIndex: Math.max(0, pagination.page - 1), pageSize: pagination.limit, pageSizeOptions: [10, 25, 50, 100], showFirstLastButtons: true },
    emptyTitle: 'No hay configuraciones',
    emptyDescription: 'No se encontraron variables del sistema con esos filtros.',
    emptyActionLabel: 'Nueva variable',
  };
}
