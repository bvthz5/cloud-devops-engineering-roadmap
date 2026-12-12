export type ItemKind = 'qa' | 'scenario' | 'mcq' | 'reference';

export type StudyMode = 'read' | 'practice';

export interface McqOption {
  key: string;
  text: string;
}

export interface QAItem {
  id: string;
  number: string;
  question: string;
  difficulty: string;
  section: string;
  kind: ItemKind;
  answerMarkdown: string;
  options?: McqOption[];
  correctOption?: string;
}

export interface ModuleSummary {
  id: string;
  slug: string;
  title: string;
  kind: ItemKind;
  order: number;
  partIndex: number;
  questionCount: number;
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
  items: QAItem[];
}

export interface Topic {
  id: string;
  title: string;
  description: string;
  icon: string;
  overviewFile?: string;
  moduleCount: number;
  questionCount: number;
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
}
