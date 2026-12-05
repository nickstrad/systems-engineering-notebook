// Mirrors design/schema.json. Prose strings ("Text") use the inline syntax
// rendered by Inline.tsx: `code`, **strong**, *em*, [text](https://url).

export type Text = string;
export type RichPart = string | { list: Text[]; ordered?: boolean };
export type Rich = RichPart[];

export type Level = 'beginner' | 'intermediate' | 'advanced';

export type NodeKind =
  | 'person'
  | 'system'
  | 'external'
  | 'container'
  | 'database'
  | 'queue'
  | 'component';

export type DiagramNode = {
  id: string;
  label: string;
  kind: NodeKind;
  tech?: string;
  description?: string;
  col: number;
  row: number;
};
export type DiagramEdge = { from: string; to: string; label: string; tech?: string };
export type DiagramBoundary = { label: string; nodes: string[] };

export type OverviewBlock = { type: 'overview'; lede: Text; prompt: Text; learn: Text[] };
export type SectionBlock = { type: 'section'; heading: string; body: Rich };
export type CodeBlock = { type: 'code'; language: string; code: string; caption?: Text };
export type DiagramBlock = {
  type: 'diagram';
  title: string;
  level: 'context' | 'container' | 'component';
  caption?: Text;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  boundaries?: DiagramBoundary[];
};
export type GlossaryBlock = {
  type: 'glossary';
  heading?: string;
  terms: { term: string; definition: Text; why?: Text }[];
};
export type CalloutBlock = {
  type: 'callout';
  tone: 'insight' | 'pitfall' | 'interview';
  title?: string;
  body: Text;
};
export type TradeoffsBlock = {
  type: 'tradeoffs';
  heading?: string;
  options: string[];
  dimensions: { name: string; values: Text[] }[];
  verdict?: Text;
};
export type ReferencesBlock = {
  type: 'references';
  heading?: string;
  items: { title: string; url: string; note: Text }[];
};

type WidgetBase = { type: 'widget'; title: string; intro?: Text };
export type EstimatorFormat = 'number' | 'bytes' | 'rate' | 'percent';
export type EstimatorInput = {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  default: number;
  unit?: string;
  scale?: 'linear' | 'log';
};
export type EstimatorOutput = {
  id: string;
  label: string;
  formula: string;
  unit?: string;
  format?: EstimatorFormat;
  note?: Text;
};
export type EstimatorWidgetBlock = WidgetBase & {
  kind: 'estimator';
  inputs: EstimatorInput[];
  outputs: EstimatorOutput[];
};
export type StepperWidgetBlock = WidgetBase & {
  kind: 'stepper';
  steps: { title: string; actor?: string; body: Text }[];
};
export type WidgetBlock = EstimatorWidgetBlock | StepperWidgetBlock;

export type Block =
  | OverviewBlock
  | SectionBlock
  | CodeBlock
  | DiagramBlock
  | GlossaryBlock
  | WidgetBlock
  | CalloutBlock
  | TradeoffsBlock
  | ReferencesBlock;

export type Tutorial = {
  slug: string;
  title: string;
  date: string;
  summary: string;
  system: string;
  level: Level;
  tags: string[];
  blocks: Block[];
};

export type TutorialEntry = Tutorial & { minutes: number };
