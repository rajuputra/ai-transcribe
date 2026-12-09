export type TenantRole = 'owner' | 'admin' | 'member';
export type TenantPlan = 'starter' | 'team' | 'enterprise';
export type MeetingSource = 'microphone' | 'meeting_audio' | 'upload' | 'demo';
export type MeetingStatus = 'draft' | 'completed' | 'archived';

export interface TranscriptSegment {
  id: string;
  speaker: string;
  text: string;
  offsetSec: number;
  timestampLabel: string;
}

export interface ActionItem {
  id: string;
  task: string;
  owner: string;
  deadline: string;
  done: boolean;
}

export interface MeetingSummary {
  executiveSummary: string;
  meetingType: string;
  keyPoints: string[];
  decisions: string[];
  actionItems: ActionItem[];
  topics: string[];
}

export interface MeetingRecord {
  id: string;
  tenantId: string;
  authorId: string;
  authorName: string;
  title: string;
  source: MeetingSource;
  language: string;
  status: MeetingStatus;
  durationSec: number;
  wordCount: number;
  transcriptText: string;
  segments: TranscriptSegment[];
  summary?: MeetingSummary;
  tags: string[];
  createdAtIso: string;
  updatedAtIso: string;
}

export interface TenantWorkspace {
  id: string;
  name: string;
  slug: string;
  plan: TenantPlan;
  ownerId: string;
  role: TenantRole;
  createdAtIso: string;
}

export interface TenantMember {
  uid: string;
  tenantId: string;
  displayName: string;
  role: TenantRole;
  joinedAtIso: string;
}

export interface MobileLocalMeeting {
  id: string;
  title: string;
  deviceStorageKey: string;
  savedAtIso: string;
  durationSec: number;
  wordCount: number;
  transcriptText: string;
  summary?: MeetingSummary;
  sizeBytes: number;
}
