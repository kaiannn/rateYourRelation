/** 问卷题目（由 JSON 扩展） */
export type QuestionType = "likert" | "text" | "single_choice";

export interface QuestionScale {
  min: number;
  max: number;
  minLabel?: string;
  maxLabel?: string;
  step?: number;
}

export interface ChoiceOption {
  value: string;
  label: string;
}

export interface Question {
  id: string;
  text: string;
  type: QuestionType;
  hint?: string;
  optional?: boolean;
  scale?: QuestionScale;
  choices?: ChoiceOption[];
}

export interface Questionnaire {
  id: string;
  title: string;
  description?: string;
  tags?: string[];
  questions: Question[];
}

/** 系统动力学模型（由 JSON 扩展） */
export type LoopType = "R" | "B";

export interface FeedbackLoop {
  id: string;
  name: string;
  type: LoopType;
  summary: string;
  /** 可操作的干预提示（非医疗建议） */
  intervention?: string;
}

export type SDNodeKind = "stock" | "variable" | "flow";

export interface SDNode {
  id: string;
  label: string;
  kind?: SDNodeKind;
  x: number;
  y: number;
}

export interface SDEdge {
  from: string;
  to: string;
  /** + 同向增强；- 反向；省略则中性 */
  polarity?: "+" | "-";
  label?: string;
}

export interface SDDiagram {
  width?: number;
  height?: number;
  nodes: SDNode[];
  edges: SDEdge[];
}

export interface SystemModel {
  id: string;
  title: string;
  subtitle?: string;
  /** 文献或概念出处，供严肃使用者追溯 */
  references?: string[];
  /** 主叙事（多段用 \n\n 分隔） */
  narrative: string;
  /** 存量/流量等口语化说明 */
  stocks_note?: string;
  loops: FeedbackLoop[];
  diagram?: SDDiagram;
}
