import {
  SystemSetting, SystemSettingGroup as Group, SystemSettingKey as Key, SystemSettingValueType as Type,
  formatSystemSettingValue,
} from '../data-access/system-settings.models';
import { mapSystemSettingToFormValue, mapSystemSettingFormToCreatePayload, mapSystemSettingFormToUpdatePayload } from './system-settings-form.mapper';
import { buildSystemSettingsTableConfig } from './system-settings-table.config';
import { parseSettingNumber } from '../utils/system-setting-value.utils';

/** Focused regression cases for the form/API and table contracts. */
describe('System settings contracts', () => {
  const setting: SystemSetting = {
    id: 'test-id', key: Key.PLATFORM_COMMISSION_PERCENT, group: Group.COMMISSION,
    valueType: Type.NUMBER, value: 0, description: null, active: true,
    isPublic: false, isSecret: false, updatedBy: null,
  };
  const form = mapSystemSettingToFormValue(setting);

  it('keeps explicit zero and false', () => {
    expect(mapSystemSettingFormToCreatePayload(form).value).toBe(0);
    expect(mapSystemSettingFormToCreatePayload({ ...form, key: 'test.bool', valueType: Type.BOOLEAN, valueBoolean: false }).value).toBeFalse();
    expect(parseSettingNumber('0')).toBe(0);
    expect(parseSettingNumber('  ')).toBeUndefined();
    expect(parseSettingNumber(false)).toBeUndefined();
  });

  it('rejects blank, invalid, and out-of-range numeric values', () => {
    for (const valueText of ['', ' ', 'NaN', 'Infinity', '-1', '101']) {
      expect(() => mapSystemSettingFormToCreatePayload({ ...form, valueText })).toThrow();
    }
  });

  it('normalizes valid currency and rejects invalid currency', () => {
    const currency = { ...form, key: Key.PRICING_DEFAULT_CURRENCY, valueType: Type.STRING };
    expect(mapSystemSettingFormToCreatePayload({ ...currency, valueText: 'cup' }).value).toBe('CUP');
    expect(() => mapSystemSettingFormToCreatePayload({ ...currency, valueText: 'CUP invalid' })).toThrow();
  });

  it('requires a JSON object rather than silently replacing empty input', () => {
    const json = { ...form, key: 'test.json', valueType: Type.JSON };
    for (const valueText of ['', 'null', '[]', 'false', 'not json']) {
      expect(() => mapSystemSettingFormToCreatePayload({ ...json, valueText })).toThrow();
    }
    expect(mapSystemSettingFormToCreatePayload({ ...json, valueText: '{"enabled":false}' }).value).toEqual({ enabled: false });
  });

  it('does not send a masked secret during metadata edits', () => {
    const secret = { ...setting, key: 'test.secret', valueType: Type.JSON, value: { synthetic: 'never display' }, isSecret: true };
    const draft = mapSystemSettingToFormValue(secret);
    expect(draft.valueText).toBe('');
    expect(formatSystemSettingValue(secret)).toBe('••••••');
    expect(mapSystemSettingFormToUpdatePayload({ ...draft, description: 'Updated' }, secret).value).toBeUndefined();
    expect(() => mapSystemSettingFormToUpdatePayload({ ...draft, isPublic: true }, secret)).toThrow();
    expect(() => mapSystemSettingFormToUpdatePayload({ ...draft, isSecret: false }, secret)).toThrow();
    expect(mapSystemSettingFormToUpdatePayload({ ...draft, replaceSecretValue: true, valueText: '{"enabled":true}' }, secret).value).toEqual({ enabled: true });
  });

  it('does not replace an unchanged value and keeps key immutable', () => {
    const patch = mapSystemSettingFormToUpdatePayload({ ...form, description: 'new', key: 'ignored' }, setting);
    expect(patch.value).toBeUndefined();
    expect('key' in patch).toBeFalse();
    expect(patch.description).toBe('new');
  });

  it('connects server pagination and false filters to the actual shared table', () => {
    const table = buildSystemSettingsTableConfig({ search: 'commission', active: false, isPublic: false }, {
      total: 23, page: 2, limit: 10, pageCount: 3, hasNext: true, hasPrev: true, nextPage: 3, prevPage: 1,
    }, setting.key);
    expect(table.trackBy(setting)).toBe(setting.key);
    expect(table.toolbar?.search?.value).toBe('commission');
    expect(table.toolbar?.filters?.find(f => f.key === 'active')?.value).toBeFalse();
    expect(table.toolbar?.filters?.find(f => f.key === 'isPublic')?.value).toBeFalse();
    expect(table.pagination?.length).toBe(23);
    expect(table.pagination?.pageIndex).toBe(1);
    expect(table.actions?.find(a => a.key === 'toggle-active')?.disabled?.(setting)).toBeTrue();
  });
});
