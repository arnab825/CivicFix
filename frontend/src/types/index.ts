export type UserRole = 'citizen' | 'administrator' | 'field_worker';

export type IssueSeverity = 'low' | 'medium' | 'high' | 'critical';

export type IssueStatus =
  | 'submitted'
  | 'under_review'
  | 'verified'
  | 'assigned'
  | 'in_progress'
  | 'resolved'
  | 'closed'
  | 'rejected'
  | 'on_hold'
  | 'reopened';

export interface Department {
  id: string;
  name: string;
  description?: string | null;
  contact_email?: string | null;
  is_active: boolean;
}

export interface IssueCategory {
  id: string;
  name: string;
  slug: string;
  icon?: string | null;
  is_active: boolean;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  department_id?: string | null;
  department?: Department | null;
  phone?: string | null;
  avatar_url?: string | null;
  is_active: boolean;
  created_at: string;
}

export interface IssueImage {
  id: string;
  issue_id: string;
  uploaded_by: string;
  storage_path: string;
  public_url: string;
  image_type: 'report' | 'before' | 'after';
  created_at: string;
}

export interface IssueStatusHistory {
  id: string;
  issue_id: string;
  from_status?: string | null;
  to_status: IssueStatus;
  changed_by: string;
  note?: string | null;
  created_at: string;
}

export interface IssueComment {
  id: string;
  issue_id: string;
  author_id: string;
  author?: Profile | null;
  content: string;
  is_internal: boolean;
  created_at: string;
}

export interface Issue {
  id: string;
  report_code: string;
  title: string;
  description: string;
  category_id: string;
  category?: IssueCategory | null;
  severity: IssueSeverity;
  status: IssueStatus;
  latitude: number;
  longitude: number;
  address?: string | null;
  reporter_id: string;
  reporter?: Profile | null;
  department_id?: string | null;
  department?: Department | null;
  assigned_worker_id?: string | null;
  resolution_deadline?: string | null;
  created_at: string;
  updated_at: string;
  images: IssueImage[];
  status_history?: IssueStatusHistory[];
  comments?: IssueComment[];
  preferred_language?: string | null;
  detected_language?: string | null;
  language_confidence?: number | null;
  is_code_switched?: boolean;
  translated_title?: string | null;
  translated_description?: string | null;
  predicted_category_slug?: string | null;
  classification_confidence?: number | null;
  nlp_status?: string | null;
  nlp_model_version?: string | null;
  moderation_status?: string | null;
  moderation_reason?: string | null;
  moderation_confidence?: number | null;
  moderation_flags?: string | null;
  moderation_model_version?: string | null;
  moderation_reviewed_by?: string | null;
  moderation_reviewed_at?: string | null;
  moderation_notes?: string | null;
}

export interface Assignment {
  id: string;
  issue_id: string;
  worker_id: string;
  assigned_by: string;
  status: 'pending' | 'accepted' | 'rejected' | 'completed';
  notes?: string | null;
  created_at: string;
  updated_at: string;
  issue?: Issue | null;
  worker?: Profile | null;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  issue_id?: string | null;
  type: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface AnalyticsSummary {
  total_issues: number;
  pending_issues: number;
  verified_issues: number;
  assigned_issues: number;
  in_progress_issues: number;
  resolved_issues: number;
  overdue_issues: number;
  avg_resolution_hours?: number | null;
}

export interface AnalyticsTrends {
  by_category: { category: string; count: number }[];
  by_department: { department: string; total: number; resolved: number }[];
  monthly_trends: { month: string; count: number }[];
}
