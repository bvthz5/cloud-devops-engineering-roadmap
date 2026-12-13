export interface FlagRow {
  flag: string;
  longOption?: string;
  meaning: string;
}

export type CommandCategory =
  | 'Flag Basics & Help'
  | 'Files & Directories'
  | 'File Viewing & Text'
  | 'Searching & Streams'
  | 'Permissions & Ownership'
  | 'Users & Groups'
  | 'Processes & Services'
  | 'Disk & Storage'
  | 'Networking & DNS'
  | 'SSH & Remote Access'
  | 'Packages & Archives'
  | 'System & Scheduling'
  | 'DevOps & Azure';

export interface CommandDoc {
  id: string;
  name: string;
  syntax: string;
  category: CommandCategory;
  summary: string;
  flags: FlagRow[];
  examples: string[];
  details?: string[];
  warning?: string;
}

export interface CommandExercise {
  id: number;
  level: string;
  prompt: string;
  answer: string;
  explanation: string;
}

export const COMMAND_CATEGORIES: CommandCategory[] = [
  'Flag Basics & Help',
  'Files & Directories',
  'File Viewing & Text',
  'Searching & Streams',
  'Permissions & Ownership',
  'Users & Groups',
  'Processes & Services',
  'Disk & Storage',
  'Networking & DNS',
  'SSH & Remote Access',
  'Packages & Archives',
  'System & Scheduling',
  'DevOps & Azure',
];
