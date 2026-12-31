import type { AuthUserDto } from '@/lib/apiClient';

const tenantId = '00000000-0000-4000-a000-0000000000d0';

export const DEMO_OWNER_EMAIL = 'owner@tradecore.example';

/** Fictional people. There are no passwords: the demo session is only a role choice. */
export const DEMO_USERS: ReadonlyArray<AuthUserDto> = [
  { userId: '00000000-0000-4000-a000-0000000000d1', tenantId, email: DEMO_OWNER_EMAIL, fullName: 'ليث الكرخي', role: 'Owner' },
  { userId: '00000000-0000-4000-a000-0000000000d2', tenantId, email: 'warehouse@tradecore.example', fullName: 'رنا الموصلي', role: 'WarehouseManager' },
  { userId: '00000000-0000-4000-a000-0000000000d3', tenantId, email: 'sales@tradecore.example', fullName: 'أمير البصري', role: 'SalesClerk' },
];
