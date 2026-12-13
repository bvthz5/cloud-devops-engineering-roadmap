export type ItemKind = 'qa' | 'scenario' | 'mcq' | 'reference' | 'study-unit';

export type StudyMode = 'read' | 'practice';

export interface McqOption {
  key: string;
  text: string;
}

export type ExamQuestionType = 'single' | 'multi' | 'reorder' | 'dropdown';

export interface ReorderConfig {
  actions: { id: string; text: string }[];
  correctOrder: string[];
  slotCount?: number;
}

export interface DropdownSlot {
  id: string;
  label?: string;
  options: string[];
  correct: string;
}

export interface DropdownConfig {
  promptTemplate: string;
  slots: DropdownSlot[];
}

export interface CaseStudySection {
  id: string;
  title: string;
  markdown: string;
}

export interface CaseStudyBrief {
  id: string;
  title: string;
  sections: CaseStudySection[];
}

export interface QAItem {
  id: string;
  number: string;
  question: string;
  difficulty: string;
  section: string;
  kind: 'qa' | 'scenario' | 'mcq' | 'reference';
  answerMarkdown: string;
  options?: McqOption[];
  correctOption?: string;
  correctOptions?: string[];
  selectCount?: number;
  questionType?: ExamQuestionType;
  difficultyLevel?: 'easy' | 'hard';
  examTrack?: string;
  variantGroup?: string;
  domainId?: 'D1' | 'D2' | 'D3' | 'D4' | 'D5';
  domainLabel?: string;
  examTags?: string[];
  reorderConfig?: ReorderConfig;
  dropdownConfig?: DropdownConfig;
  caseStudy?: CaseStudyBrief;
}

export interface StudySection {
  id: string;
  title: string;
  markdown: string;
  sourcePath: string;
  category: 'note' | 'scenario' | 'troubleshooting' | 'practice' | 'revision';
  track?: string;
  trackLabel?: string;
}

export interface ModuleSummary {
  id: string;
  slug: string;
  title: string;
  kind: ItemKind;
  order: number;
  partIndex: number;
  questionCount: number;
  noteCount?: number;
  scenarioCount?: number;
  mcqCount?: number;
  difficulties: string[];
  sourcePath: string;
  dataFile: string;
}

export interface ModulePayload {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  collectionId: string;
  topicId: string;
  topicTitle: string;
  sourcePath: string;
  kind: ItemKind;
  introMarkdown: string;
  notes?: StudySection[];
  scenarios?: StudySection[];
  items: QAItem[];
  mcqs?: QAItem[];
}

export interface Topic {
  id: string;
  title: string;
  description: string;
  icon: string;
  overviewFile?: string;
  moduleCount: number;
  questionCount: number;
  noteCount?: number;
  mcqCount?: number;
  modules: ModuleSummary[];
}

export interface Collection {
  id: string;
  title: string;
  subtitle: string;
  topics: Topic[];
}

export interface Catalog {
  generatedAt: string;
  stats: {
    collections: number;
    topics: number;
    modules: number;
    questions: number;
    notes: number;
    mcqs: number;
  };
  collections: Collection[];
}

export interface SearchEntry {
  id: string;
  itemId: string;
  moduleId: string;
  moduleTitle: string;
  topicId: string;
  topicTitle: string;
  collectionId: string;
  number: string;
  question: string;
  difficulty: string;
  kind: ItemKind;
  targetTab?: 'notes' | 'scenarios' | 'qa' | 'mcq';
}
