export type UserRole = 'Student' | 'Parent' | 'Bursar' | 'Admin';

export type PaymentLifecycleStatus =
  | 'INITIATED'
  | 'PENDING'
  | 'PAID'
  | 'FAILED'
  | 'REVERSED';

export type PaymentChannel = 'BANK_TRANSFER_VA' | 'CARD' | 'USSD';

export type ClearanceStatus =
  | 'NOT_CLEARED'
  | 'PARTIAL_INSTALLMENT_CLEARED'
  | 'TUITION_CLEARED';

export type LedgerEntryType = 'DEBIT' | 'CREDIT';

export type LedgerCategory =
  | 'INVOICE_CHARGE'
  | 'VERIFIED_PAYMENT'
  | 'SCHOLARSHIP_WAIVER'
  | 'REVERSAL';

export interface User {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  mfaEnabled: boolean;
  location: string;
  avatarInitials: string;
  linkedStudentIds?: string[];
}

export interface Student {
  id: string;
  userId: string;
  matricNumber: string;
  fullName: string;
  faculty: string;
  department: string;
  level: 100 | 200 | 300 | 400;
  programType: string;
  email: string;
  phone: string;
  residencyStatus: 'On-Campus Hostel' | 'Off-Campus';
  examDocketEligible: boolean;
  courseRegistrationEligible: boolean;
}

export interface GuardianLink {
  id: string;
  guardianUserId: string;
  studentId: string;
  relationship: 'Father' | 'Mother' | 'Institutional Sponsor' | 'Guardian';
  verified: boolean;
  verifiedAt: string;
}

export interface FeeHead {
  id: string;
  code: string;
  name: string;
  bucket:
    | 'Tuition'
    | 'Hostel Accommodation'
    | 'ICT & E-Library'
    | 'Matriculation'
    | 'Acceptance'
    | 'Sundry';
  settlementSubAccount: string;
  settlementBank: string;
  splitPercentage: number;
}

export interface InstallmentRule {
  id: string;
  label: string;
  trancheNumber: 1 | 2;
  percentage: number;
  dueDate: string;
  grantsCourseRegistration: boolean;
  grantsExamDocket: boolean;
}

export interface AcademicSession {
  id: string;
  name: string;
  semester: 'First Semester' | 'Second Semester' | 'Full Session 2026/2027';
  isActive: boolean;
  installmentRules: InstallmentRule[];
}

export interface InvoiceItem {
  id: string;
  invoiceId: string;
  feeHeadId: string;
  feeHeadCode: string;
  feeHeadName: string;
  bucket: FeeHead['bucket'];
  amountNgn: number;
  dueDate: string;
  installmentTranche: 1 | 2;
  settlementSubAccount: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  studentId: string;
  sessionId: string;
  sessionName: string;
  createdAt: string;
  dueDate: string;
  items: InvoiceItem[];
}

export interface SplitAllocation {
  feeHeadCode: string;
  feeHeadName: string;
  settlementSubAccount: string;
  settlementBank: string;
  amountNgn: number;
  settlementCycle: 'T+1';
}

export interface PaymentTransaction {
  id: string;
  transactionRef: string;
  idempotencyKey: string;
  studentId: string;
  invoiceId: string;
  payerUserId: string;
  payerName: string;
  channel: PaymentChannel;
  virtualAccountNumber?: string;
  virtualAccountBank?: string;
  gatewayProvider: 'CBN-PSSP PayRail NG';
  gatewayEventId?: string;
  hmacSignature?: string;
  hmacVerified: boolean;
  coreAmountNgn: number;
  convenienceFeeNgn: number;
  totalChargedNgn: number;
  selectedItemIds: string[];
  splitMetadata: SplitAllocation[];
  status: PaymentLifecycleStatus;
  initiatedAt: string;
  updatedAt: string;
  settledAt?: string;
  settlementBatchId?: string;
  failureReason?: string;
}

export interface LedgerEntry {
  id: string;
  sequenceNumber: number;
  studentId: string;
  invoiceId: string;
  transactionId?: string;
  entryType: LedgerEntryType;
  category: LedgerCategory;
  description: string;
  feeHeadName?: string;
  amountNgn: number;
  createdAt: string;
  actorName: string;
  immutableHash: string;
  previousHash: string;
}

export interface Receipt {
  id: string;
  receiptNumber: string;
  transactionId: string;
  studentId: string;
  matricNumber: string;
  studentName: string;
  faculty: string;
  level: number;
  sessionName: string;
  payerName: string;
  channel: PaymentChannel;
  coreAmountNgn: number;
  convenienceFeeNgn: number;
  totalChargedNgn: number;
  itemizedBreakdown: {
    feeHeadName: string;
    amountNgn: number;
    settlementSubAccount: string;
  }[];
  issuedAt: string;
  verificationCode: string;
  cryptographicHash: string;
  qrPayload: string;
  qrDataUrl?: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  actorUserId: string;
  actorName: string;
  actorRole: UserRole | 'SYSTEM_ORCHESTRATOR' | 'CBN_GATEWAY';
  action: string;
  entityType:
    | 'PAYMENT'
    | 'WEBHOOK'
    | 'LEDGER'
    | 'RECEIPT'
    | 'CLEARANCE'
    | 'AUTH'
    | 'FEE_RULE';
  entityId: string;
  details: string;
  ipAddress: string;
  encryptionStandard: 'TLS 1.3 / AES-256';
}

export interface ClearanceSyncEvent {
  id: string;
  studentId: string;
  matricNumber: string;
  studentName: string;
  clearanceStatus: ClearanceStatus;
  courseRegistrationUnlocked: boolean;
  examDocketUnlocked: boolean;
  syncMethod: 'WEBHOOK' | 'REST_API' | 'CSV_BATCH';
  targetSystem: 'AMU Student Records & Registry Portal';
  dispatchedAt: string;
  httpStatus: number;
  payloadSummary: string;
}

export interface NotificationDispatch {
  id: string;
  studentId: string;
  recipientName: string;
  channels: ('EMAIL' | 'SMS' | 'WHATSAPP')[];
  subject: string;
  message: string;
  sentAt: string;
}

export interface CreateStudentFeeInput {
  actorUserId: string;
  name: string;
  amountNgn: number;
  dueDate: string;
  bucket: FeeHead['bucket'];
  studentId?: string;
}

export interface CreateStudentFeeResult {
  feeHead: FeeHead;
  itemCount: number;
  studentsCount: number;
}

export interface StudentFinancialSummary {
  student: Student;
  invoice: Invoice;
  totalBilledNgn: number;
  totalCreditedNgn: number;
  totalWaivedNgn: number;
  outstandingBalanceNgn: number;
  paidPercentage: number;
  clearanceStatus: ClearanceStatus;
  clearanceLabel: string;
  paidItemIds: string[];
  itemPaidMap: Record<string, number>;
  firstInstallmentThresholdNgn: number;
  firstInstallmentMet: boolean;
  nextDueDate: string;
  ledgerEntries: LedgerEntry[];
  transactions: PaymentTransaction[];
  receipts: Receipt[];
  notifications: NotificationDispatch[];
}

