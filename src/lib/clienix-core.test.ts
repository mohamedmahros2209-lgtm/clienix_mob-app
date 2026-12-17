import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWhatsAppShareUrl,
  canViewField,
  detectDocType,
  formatFileSize,
  formatLegalEntityLabel,
  maskClientRecord,
  normalizeArabicSearch,
  normalizeDigits,
} from './clienix-core.ts';
import type { ClientRecord, ClienixUser } from '../types/clienix.ts';

test('normalizeDigits converts Arabic and Persian digits to ASCII', () => {
  assert.equal(normalizeDigits('٥٧١/٢٠٢٥'), '571/2025');
  assert.equal(normalizeDigits('۳۱۲-۴۴۵'), '312-445');
});

test('normalizeArabicSearch unifies alef, teh marbuta, and alef maqsura', () => {
  assert.equal(normalizeArabicSearch('شركة الأمل للتجارة'), normalizeArabicSearch('شركه الامل للتجاره'));
  assert.equal(normalizeArabicSearch('موسسة مُصطفى'), normalizeArabicSearch('موسسه مصطفي'));
});

test('formatLegalEntityLabel resolves numeric codes 1-9 and Arabic names', () => {
  assert.equal(formatLegalEntityLabel('1'), 'فردي');
  assert.equal(formatLegalEntityLabel('6 - شركة'), 'ذات مسؤولية محدودة');
  assert.equal(formatLegalEntityLabel('٩'), 'مساهمة');
  assert.equal(formatLegalEntityLabel('مساهمة'), 'مساهمة');
});

test('canViewField and maskClientRecord respect non-admin field permissions', () => {
  const restrictedUser: ClienixUser = {
    id: 2,
    username: 'staff',
    role: 'user',
    client_scope: 'selected',
    is_active: true,
    can_add: false,
    can_edit: false,
    can_delete: false,
    can_upload: false,
    can_view_phone: false,
    can_view_national_id: false,
    can_view_tax_number: true,
    can_view_commercial_register: true,
    can_view_address: false,
    can_view_tax_office: true,
    can_view_portals: false,
    can_view_reports: true,
  };

  assert.equal(canViewField(restrictedUser, 'phone'), false);
  assert.equal(canViewField(restrictedUser, 'tax_number'), true);
  assert.equal(canViewField(restrictedUser, 'portals'), false);

  const client: ClientRecord = {
    id: 1,
    client_name: 'شركة النور',
    file_number: '571',
    file_sub: '',
    tax_number: '312-445-890',
    commercial_register: '98412',
    national_id: '28405120102341',
    activity: 'تجارة',
    phone: '01012345678',
    contact_person: 'محمود',
    address: 'الدقي',
    tax_office: 'مأمورية الدقي',
    legal_entity: 'فردي',
    notes: '',
    archived: 0,
    is_vat: 1,
    is_withholding: 0,
    display_order: 1,
  };

  const masked = maskClientRecord(client, restrictedUser);
  assert.equal(masked.phone, 'محجوب');
  assert.equal(masked.national_id, 'محجوب');
  assert.equal(masked.address, 'محجوب');
  assert.equal(masked.tax_number, '312-445-890');
});

test('detectDocType classifies pdf, images, text, and office documents', () => {
  assert.equal(detectDocType('Archive/571/card.PDF').kind, 'pdf');
  assert.equal(detectDocType('Archive/571/scan.jpg').kind, 'image');
  assert.equal(detectDocType('Archive/571/vat.csv').kind, 'text');
  assert.equal(detectDocType('Archive/571/budget.xlsx').kind, 'office');
  assert.equal(detectDocType('Archive/571/unknown.dat').kind, 'other');
});

test('formatFileSize and buildWhatsAppShareUrl format cleanly', () => {
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2.0 KB');
  assert.ok(buildWhatsAppShareUrl('ملف الضرائب').includes('https://api.whatsapp.com/send?text='));
});
