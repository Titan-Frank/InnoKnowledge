import type {
  ApiNode, ApiEdge, ApiProfile, ApiMention, ApiEvidence, ApiNodeCard, ApiUnit,
} from './models.js';
import type { Framework } from './framework.js';
import type { PatternLibrary } from './patterns.js';
import type { OutlineData } from './outline.js';

// ── GET /api/health ───────────────────────────────────────

export interface HealthResponse {
  ok: true;
  db: string;
}

// ── GET /api/meta ─────────────────────────────────────────

export interface SourceSummary {
  [key: string]: unknown;
  key: string;
  label: string;
  description: string;
  has_profiles: boolean;
  book_count: number;
  books: Array<{ book_id: string }>;
  is_active: boolean;
  root_path: string;
}

export interface MetaResponse {
  active_source: string | null;
  sources: SourceSummary[];
}

// ── GET /api/source/:key/bundle ───────────────────────────

export interface BundleSourceInfo {
  key: string;
  label: string;
  description: string;
  hasProfiles: boolean;
  isActive: boolean;
  rootPath: string;
  nodeCardPath: string;
}

export interface ApiBookBundle {
  [key: string]: unknown;
  bookId: string;
  outline: OutlineData | null;
  mentions: ApiMention[];
  evidence: ApiEvidence[];
}

export interface BundleResponse {
  source: BundleSourceInfo;
  nodes: ApiNode[];
  edges: ApiEdge[];
  profiles: ApiProfile[];
  framework: Framework;
  patterns: PatternLibrary;
  books: ApiBookBundle[];
  loadWarnings: string[];
}

export interface SemanticNeighbor {
  node_id: string;
  similarity: number;
}

export interface SemanticNeighborsResponse {
  dataset_id: string;
  node_id: string;
  neighbors: SemanticNeighbor[];
}

// ── GET /api/annotation/textbooks ────────────────────────

export interface AnnotationLessonSummary {
  lesson_id: string;
  title: string;
  label: string;
  source_path: string;
  md_start: number;
  md_end: number;
  line_count: number;
  page_start: number | null;
  page_end: number | null;
  preview: string;
}

export interface AnnotationTextbookSummary {
  book_id: string;
  title: string;
  source_path: string;
  line_count: number;
  lesson_count: number;
  lessons: AnnotationLessonSummary[];
}

export interface AnnotationTextbookListResponse {
  generated_at: string;
  books: AnnotationTextbookSummary[];
}

export interface AnnotationLessonTextResponse {
  book: Omit<AnnotationTextbookSummary, 'lessons'>;
  lesson: AnnotationLessonSummary & {
    source_text: string;
    lines: string[];
  };
}

// ── GET /api/source/:key/node-card/:node_id ───────────────

export type NodeCardResponse = ApiNodeCard;

// ── GET /api/source/:key/unit/:node_id ──────────────────────

export type UnitResponse = ApiUnit;

// ── GET /api/source/:key/search ───────────────────────────

export interface SearchHit {
  id: string;
  canonical_name: string;
  node_kind: string;
  node_layer: string;
  score: number;
  text_match: boolean;
  vector_match: boolean;
  similarity: number | null;
  definition?: string;
  books?: Array<{ book_id: string; title: string }>;
}

export interface LearningBook { book_id: string; title: string; subject?: string; stage?: string; grade?: string; publisher?: string; }
export interface LearningCatalog { dataset_id: string; books: LearningBook[]; }
export interface LearningNetworkEntry { node: LearningUnitSummary | null; }
/** Lightweight complete graph for the public explorer. Bodies and evidence load on demand. */
export interface LearningAtlas {
  nodes: Array<LearningUnitSummary & { book_ids: string[] }>;
  edges: Array<{ id: string; type: string; from_id: string; to_id: string; directionality: string }>;
}
export interface LearningUnitSummary { id: string; name: string; kind: string; definition: string; }
export interface LearningSectionUnits { items: LearningUnitSummary[]; total: number; offset: number; }
export interface LearningNetworkRelation { id: string; type: string; from_id: string; to_id: string; directionality: string; node: LearningUnitSummary; }
export interface LearningNetwork {
  center: LearningUnitSummary;
  /** Paginated direct relationships, independent of the bounded canvas. */
  relations: LearningNetworkRelation[];
  total: number;
  offset: number;
  interconnections?: Array<{ id: string; type: string; from_id: string; to_id: string; directionality: string }>;
  neighborhood?: {
    hops: number;
    /** Depth along the displayed expansion paths, not a dependency claim. */
    nodes: Array<LearningUnitSummary & { depth: number }>;
    edges: Array<{ id: string; type: string; from_id: string; to_id: string; directionality: string }>;
    truncated: boolean;
  };
}

export interface SearchResponse {
  query: string;
  source: string;
  hits: SearchHit[];
  mode: 'full' | 'text_only';
}

// ── Runtime retrieval and grounded generation ─────────────

export type UnitRetrievalMode = 'hybrid' | 'text' | 'vector';
export type UnitRetrievalExecutionMode = 'full' | 'text_only';

export interface UnitRetrievalHit {
  node_id: string;
  canonical_name: string;
  node_kind: string;
  node_layer: string;
  score: number;
  text_match: boolean;
  vector_match: boolean;
  similarity: number | null;
  reasons: string[];
  unit: ApiUnit;
}

export interface UnitRetrievalResponse {
  query: string;
  source: string;
  mode: UnitRetrievalExecutionMode;
  requested_mode: UnitRetrievalMode;
  hits: UnitRetrievalHit[];
}

export interface GroundedGenerationRequest {
  question: string;
  limit?: number;
  retrieval_mode?: UnitRetrievalMode;
}

export interface GroundedGenerationCitation {
  node_id: string;
  evidence_id: string;
  note?: string;
}

export interface GroundedGenerationInvalidCitation extends GroundedGenerationCitation {
  reason: string;
}

export interface GroundedGenerationResponse {
  question: string;
  source: string;
  answer: string;
  citations: GroundedGenerationCitation[];
  unsupported_claims: string[];
  used_node_ids: string[];
  retrieval: UnitRetrievalResponse;
  grounding: {
    status: 'grounded' | 'partial' | 'insufficient_context' | 'model_error';
    valid_citation_count: number;
    invalid_citation_count: number;
    invalid_citations: GroundedGenerationInvalidCitation[];
    cited_evidence_ids: string[];
  };
  model: string;
}

export type GroundedGenerationStreamEvent =
  | {
      type: 'retrieval';
      retrieval: UnitRetrievalResponse;
    }
  | {
      type: 'answer_delta';
      delta: string;
    }
  | {
      type: 'complete';
      response: GroundedGenerationResponse;
    }
  | {
      type: 'error';
      error: string;
    };

// ── GET /api/source/:key/pipeline ────────────────────────

export interface PipelineLessonRun {
  lesson_run_id: string;
  book_id: string;
  batch_anchor: string;
  status: string;
  counts: Record<string, unknown>;
  quality_issues: string[];
  created_at: string | null;
  updated_at: string | null;
}

export interface PipelineMergeRun {
  merge_run_id: string;
  status: string;
  selection: string[];
  stats: Record<string, unknown>;
  created_at: string | null;
  updated_at: string | null;
}

export interface PipelineReviewItem {
  merge_run_id: string;
  lesson_run_id: string;
  raw_node_id: string;
  canonical_node_id: string;
  similarity: number;
  rationale: Record<string, unknown>;
  created_at: string | null;
}

export interface PipelineResponse {
  dataset_id: string;
  summary: {
    lesson_runs: number;
    staged: number;
    merging: number;
    merged: number;
    qa_passed: number;
    blocked: number;
    review_items: number;
  };
  lesson_runs: PipelineLessonRun[];
  merge_runs: PipelineMergeRun[];
  review_items: PipelineReviewItem[];
}

export interface PipelineQualityLessonRow {
  lesson_run_id: string;
  book_id: string;
  batch_anchor: string;
  status: string;
  node_count: number;
  relation_count: number;
  evidence_count: number;
  evidence_coverage: number;
  isolated_node_count: number;
  isolated_node_ratio: number;
  disconnected_components: number;
  image_review_count: number;
  merge_review_count: number;
  quality_review_count: number;
  manual_pending_items: number;
  quality_issues: string[];
  quality_warnings: string[];
  quality_review_required: boolean;
  review_node_ids: string[];
  updated_at: string | null;
}

export interface PipelineQualityDashboardResponse {
  dataset_id: string;
  generated_at: string;
  summary: {
    lesson_count: number;
    node_count: number;
    relation_count: number;
    evidence_count: number;
    evidence_coverage: number;
    isolated_node_count: number;
    isolated_node_ratio: number;
    disconnected_components: number;
    image_review_count: number;
    merge_review_count: number;
    quality_review_count: number;
    blocked_lesson_count: number;
    manual_pending_items: number;
  };
  lessons: PipelineQualityLessonRow[];
}

export type PipelineQualityReviewAction = 'accept' | 'resolved';

export interface PipelineQualityReviewUpdateRequest {
  action: PipelineQualityReviewAction;
  note?: string;
}

export interface PipelineQualityReviewUpdateResponse {
  status: 'success';
  lesson_run_id: string;
  action: PipelineQualityReviewAction;
  reviewed_at: string;
}

export type PipelineLessonBackendKind = 'openai_responses' | 'openai_chat_completions';
export type PipelineExtractionTemplateId = 'auto' | string;
export type PipelineStartStage =
  | 'mineru_source_markdown'
  | 'extract_pdf_outline'
  | 'prepare_source_markdown'
  | 'ensure_outline'
  | 'prepare_outline_chunks'
  | 'lesson_plan'
  | 'lesson_staging'
  | 'staging_quality'
  | 'canonical_commit'
  | 'assessment_staging'
  | 'assessment_quality'
  | 'assessment_commit'
  | 'normalize'
  | 'node_bodies'
  | 'pedagogical_profiles'
  | 'node_embeddings'
  | 'unit_embeddings'
  | 'strict_qa'
  | 'graph_integrity'
  | 'quality_dashboard';

export interface PipelineStartRequest {
  resume_job_id?: string;
  /** Server-derived failed units for a selective model-stage resume. */
  resume_batch_anchors?: string[];
  book_id?: string;
  pdf_path?: string;
  ocr_folder_path?: string;
  ocr_import_mode?: 'in_place' | 'copy';
  book_title?: string;
  outline_start_page?: number;
  outline_end_page?: number;
  mineru_file_url?: string;
  mineru_base_url?: string;
  mineru_model_version?: string;
  mineru_language?: string;
  mineru_page_ranges?: string;
  mineru_force?: boolean;
  dataset_id?: string;
  output_root?: string;
  parallelism?: number;
  extraction_template?: PipelineExtractionTemplateId;
  quality_retry_count?: number;
  model_retry_count?: number;
  lesson_backend_kind?: PipelineLessonBackendKind;
  lesson_subject?: string;
  lesson_school_stage?: string;
  lesson_grade_band?: string;
  enrich_context?: boolean;
  enrich_book_path?: string;
  openai_base_url?: string;
  openai_model?: string;
  vlm_api_url?: string;
  vlm_api_key?: string;
  vlm_model?: string;
  start_stage?: PipelineStartStage;
  prepare_only?: boolean;
  outline_confirmation?: string;
}

export interface PipelineStartResponse {
  job_id: string;
  status: 'started';
  command: string[];
  log_path: string;
}

export type PipelineOutlineReviewStatus = 'pending' | 'confirmed' | 'rejected';

export interface PipelineOutlinePreviewItem {
  id: string;
  kind: string;
  title: string;
  label: string;
  parent_id: string | null;
  order_path: string;
  depth: number;
  page_start: number | null;
  page_end: number | null;
  md_start: number | null;
  md_end: number | null;
  source_ids: string[];
  content_role: 'knowledge' | 'summary' | 'assessment' | 'excluded' | null;
  preview_text: string | null;
  line_count: number | null;
  alignment_status: 'matched' | 'warning' | 'inferred_from_children' | 'unmatched' | null;
  alignment_confidence: number | null;
  alignment_match_type: string | null;
}

export interface PipelineOutlineAlignmentReport {
  strategy: string;
  matched_items: number;
  total_items: number;
  matched_lessons: number;
  total_lessons: number;
  average_confidence: number;
  warning_item_ids: string[];
  unmatched_item_ids: string[];
  requires_review: boolean;
}

export interface PipelineOutlinePreviewResponse {
  dataset_id: string;
  book_id: string;
  title: string;
  source_kind: string;
  source_ref: string | null;
  source_path: string | null;
  toc_pages: { start: number; end: number } | null;
  fingerprint: string;
  review_status: PipelineOutlineReviewStatus;
  confirmed_at: string | null;
  rejected_at: string | null;
  alignment_report: PipelineOutlineAlignmentReport | null;
  summary: {
    themes: number;
    topics: number;
    lessons: number;
    chunks: number;
    knowledge_chunks: number;
    summary_chunks: number;
    assessment_chunks: number;
    pages: number;
  };
  items: PipelineOutlinePreviewItem[];
}

export interface PipelineOutlineChunkContentResponse {
  id: string;
  title: string;
  content_role: PipelineOutlinePreviewItem['content_role'];
  page_start: number | null;
  page_end: number | null;
  md_start: number;
  md_end: number;
  line_count: number;
  character_count: number;
  source_ids: string[];
  asset_base_path: string | null;
  content: string;
  truncated: boolean;
}

export interface PipelineOutlineConfirmRequest {
  fingerprint: string;
  /** Explicit human override: confirm while leaving unmatched lessons out of extraction. */
  allow_unmatched?: boolean;
}

export interface PipelineOutlineConfirmResponse {
  status: 'confirmed';
  book_id: string;
  fingerprint: string;
  confirmed_at: string;
  confirmed_with_unmatched: boolean;
  unmatched_item_ids: string[];
}

export interface PipelineOutlineRejectRequest {
  fingerprint: string;
}

export interface PipelineOutlineRejectResponse {
  status: 'rejected';
  book_id: string;
  fingerprint: string;
  rejected_at: string;
}

export interface PipelineStopResponse {
  job_id: string;
  status: 'stopped';
  message: string;
}

export interface PipelinePdfUploadResponse {
  pdf_path: string;
  file_name: string;
  size_bytes: number;
  source_fingerprint: string;
}

export type PipelineOcrImportQuality = 'complete' | 'structured';
export type PipelineOcrPreferredInput = 'markdown_with_v2' | 'content_list_v2';

export interface PipelineOcrInspectRequest {
  folder_path: string;
}

export interface PipelineOcrInspectResponse {
  source_root_path: string;
  folder_path: string;
  pdf_path: string | null;
  markdown_path: string | null;
  content_list_path: string | null;
  content_list_v2_path: string;
  images_path: string | null;
  page_count: number | null;
  block_count: number | null;
  image_count: number;
  preferred_input: PipelineOcrPreferredInput;
  quality: PipelineOcrImportQuality;
  source_fingerprint: string;
  warnings: string[];
}

export type TextbookReaderBlockType =
  | 'title'
  | 'paragraph'
  | 'list'
  | 'equation_interline'
  | 'image'
  | 'chart'
  | 'table'
  | 'page_header'
  | 'page_footer'
  | 'page_number'
  | 'page_footnote'
  | string;

export interface TextbookReaderInlineSegment {
  kind: 'text' | 'math';
  value: string;
}

export interface TextbookReaderBlock {
  id: string;
  page_index: number;
  order_index: number;
  type: TextbookReaderBlockType;
  sub_type: string | null;
  bbox: [number, number, number, number] | null;
  text: string;
  title_level: number | null;
  math: string | null;
  html: string | null;
  image_path: string | null;
  caption: string;
  footnote: string;
  list_items: string[];
  segments: TextbookReaderInlineSegment[];
  list_item_segments: TextbookReaderInlineSegment[][];
}

export type TextbookReaderEvidenceMatchKind = 'asset' | 'text' | 'page' | 'none';

export interface TextbookReaderEvidenceMatch {
  evidence_id: string;
  page_index: number | null;
  block_ids: string[];
  kind: TextbookReaderEvidenceMatchKind;
  confidence: number;
  excerpt: string;
}

export interface TextbookReaderRelatedUnit {
  node_id: string;
  name: string;
  kind: string;
  definition: string;
  summary: string;
  evidence_ids: string[];
  block_ids: string[];
}

export interface TextbookReaderPageResponse {
  dataset_id: string;
  book_id: string;
  page_count: number;
  page_index: number;
  page_number: number;
  block_count: number;
  image_count: number;
  coordinate_space: 1000;
  source_format: 'content_list_v2' | 'content_list';
  pdf_available: boolean;
  blocks: TextbookReaderBlock[];
  evidence_match: TextbookReaderEvidenceMatch | null;
  related_units: TextbookReaderRelatedUnit[];
}

export interface TextbookReaderBookSummary {
  book_id: string;
  title: string;
  page_count: number;
  source_format: 'content_list_v2' | 'content_list';
  pdf_available: boolean;
}

export interface TextbookReaderBookListResponse {
  dataset_id: string;
  books: TextbookReaderBookSummary[];
}

export interface PipelineFolderScanRequest {
  folder_path: string;
  /** Optional paired MinerU root. When omitted, sibling *_mineru_*_ocr folders are discovered. */
  ocr_folder_path?: string;
  recursive?: boolean;
}

export interface PipelineFolderPdf {
  pdf_path: string;
  file_name: string;
  relative_path: string;
  size_bytes: number;
  /** Stable catalog identity used to avoid re-hashing large server-side textbooks during metadata inference. */
  source_fingerprint: string;
  /** Explicit OCR availability for selection-list rendering. */
  ocr_status: 'ready' | 'missing';
  /** Exact MinerU bundle directory matched by relative path and textbook filename. */
  ocr_folder_path?: string;
}

export interface PipelineFolderScanResponse {
  folder_path: string;
  /** Preferred OCR root, retained for backward compatibility. */
  ocr_folder_path: string | null;
  /** All OCR libraries discovered beside or inside the scanned root. */
  ocr_folder_paths: string[];
  recursive: boolean;
  matched_ocr_count: number;
  unmatched_ocr_count: number;
  files: PipelineFolderPdf[];
}

export interface PipelineBookNode {
  id: string;
  name: string;
  kind: string;
  subkind: string | null;
  definition: string;
  status: string;
  ownership: 'created' | 'review' | 'matched';
  lesson_count: number;
  shared: boolean;
  updated_at: string | null;
}

export interface PipelineBookNodesResponse {
  dataset_id: string;
  book_id: string;
  total: number;
  nodes: PipelineBookNode[];
}

export interface PipelineJobSummary {
  job_id: string;
  book_id: string;
  book_title: string;
  status: 'running' | 'completed' | 'blocked';
  current_stage_id: string | null;
  current_stage_label: string | null;
  progress: Record<string, unknown>;
  log_path: string;
  created_at: string | null;
  updated_at: string | null;
  completed_at: string | null;
  error: string | null;
}

export interface PipelineJobListResponse {
  dataset_id: string;
  jobs: PipelineJobSummary[];
}

export interface PipelineJobStage {
  id: string;
  status: string;
  label: string;
  progress: Record<string, unknown>;
  error?: string;
  started_at: string | null;
  completed_at: string | null;
  updated_at: string | null;
}

export interface PipelineWorkerState {
  worker_slot: number;
  stage_id: string;
  status: string;
  lesson_run_id: string | null;
  batch_anchor: string | null;
  batch_label?: string | null;
  error: string | null;
  data: Record<string, unknown>;
  started_at: string | null;
  completed_at: string | null;
  updated_at: string | null;
}

export interface PipelineJobEvent {
  event_id: string;
  stage_id: string;
  event_type: string;
  status: string | null;
  worker_slot: number | null;
  lesson_run_id: string | null;
  batch_anchor: string | null;
  batch_label?: string | null;
  detail: string | null;
  data: Record<string, unknown>;
  created_at: string | null;
}

export interface PipelineJobStatusResponse {
  job_id: string;
  book_id: string;
  book_title?: string;
  status: 'unknown' | 'running' | 'completed' | 'blocked';
  log_path: string;
  context: Record<string, unknown>;
  progress: Record<string, unknown>;
  stages: PipelineJobStage[];
  current_stage: PipelineJobStage | null;
  worker_states: PipelineWorkerState[];
  recent_events: PipelineJobEvent[];
  updated_at: string | null;
  completed_at: string | null;
  error: string | null;
}

export interface TextbookMetadataRequest {
  book_id?: string;
  book_title?: string;
  pdf_path?: string;
  ocr_folder_path?: string;
  mineru_file_url?: string;
  source_fingerprint?: string;
}

export interface TextbookMetadataResponse {
  book_id: string;
  title: string;
  enrich_book_path?: string;
  enrich_book_title?: string;
  lesson_subject: string;
  lesson_school_stage: string;
  lesson_grade_band: string;
  mineru_language: string;
  mineru_page_ranges: string;
  outline_start_page: number;
  outline_end_page: number;
  extraction_template: PipelineExtractionTemplateId;
  confidence: number;
  signals: string[];
}

// ── Image Review ─────────────────────────────────────────

export type ImageReviewRelevance = 'core_content' | 'supporting' | 'decorative' | 'mismatch' | 'uncertain';
export type ImageReviewStatus = 'auto' | 'pending' | 'approved' | 'confirmed' | 'rejected';
export type ImageReviewAction = 'keep' | 'drop' | 'core_content' | 'supporting' | 'uncertain';

export interface ImageReviewDecision {
  keep: boolean;
  relevance: ImageReviewRelevance;
  reason: string;
  source: 'vlm' | 'fallback' | 'manual';
  visual_summary?: string;
  confidence?: number;
  path?: string;
  width?: number;
  height?: number;
  review_status?: ImageReviewStatus;
  reviewed_at?: string;
  reviewed_by?: string;
  manual_action?: ImageReviewAction;
}

export interface ImageReviewContext {
  source_path: string;
  source_line: number | null;
  heading_path: string[];
  before: string[];
  image_line: string;
  after: string[];
}

export interface ImageReviewItem {
  evidence_id: string;
  source_id: string;
  anchor_ref: string;
  source_path: string;
  locator: string;
  excerpt: string;
  page_start: number | null;
  page_end: number | null;
  image_url: string;
  image_path: string;
  context: ImageReviewContext;
  decision: ImageReviewDecision;
  updated_at: string | null;
}

export interface ImageReviewResponse {
  dataset_id: string;
  pending: number;
  items: ImageReviewItem[];
}

export interface ImageReviewUpdateRequest {
  action: ImageReviewAction;
  reason?: string;
}

export interface ImageReviewUpdateResponse {
  status: 'success';
  item: ImageReviewItem | null;
}

// ── Error ─────────────────────────────────────────────────

export interface PgAdminColumn {
  name: string;
  data_type: string;
  udt_name: string;
  nullable: boolean;
  primary_key: boolean;
  editable: boolean;
}

export interface PgAdminTable {
  name: string;
  group: 'catalog' | 'canonical' | 'evidence' | 'pipeline' | 'staging' | 'runtime';
  mutable: boolean;
  estimated_rows: number;
  primary_key: string[];
  columns: PgAdminColumn[];
}

export interface PgAdminCatalogResponse {
  dataset_id: string;
  schema_version: string;
  export_max_bytes: number;
  tables: PgAdminTable[];
}

export interface PgAdminRowsResponse {
  dataset_id: string;
  table: PgAdminTable;
  rows: Array<Record<string, unknown>>;
  total: number;
  limit: number;
  offset: number;
}

export interface PgAdminUpdateRequest {
  primary_key: Record<string, unknown>;
  changes: Record<string, unknown>;
}

export interface PgAdminDeleteRequest {
  primary_key: Record<string, unknown>;
  confirmation: string;
}

export interface PgAdminMutationResponse {
  status: 'success';
  table: string;
  affected: number;
  row?: Record<string, unknown>;
}

export interface PgAdminBookSummary {
  book_id: string;
  title: string;
  lesson_runs: number;
  pipeline_jobs: number;
  running_jobs: number;
  canonical_nodes: number;
  shared_nodes: number;
  edges: number;
  evidence: number;
  mentions: number;
  updated_at: string | null;
  deletable: boolean;
  blocker?: string;
}

export interface PgAdminBooksResponse {
  dataset_id: string;
  books: PgAdminBookSummary[];
}

export interface PgAdminBookDeleteRequest {
  confirmation: string;
}

export interface PgAdminBookDeleteResponse {
  status: 'success';
  dataset_id: string;
  book_id: string;
  deleted: Record<string, number>;
}

export type PgAdminExportFormat = 'combined' | 'separate';

export interface PgAdminExportRequest {
  tables: string[];
  include_books: boolean;
  /** When omitted, export the whole dataset. When present, export rows related to these textbooks. */
  book_ids?: string[];
  /** combined returns one JSON file; separate returns a ZIP containing one JSON file per table. */
  format?: PgAdminExportFormat;
}

export interface PgAdminExportTable {
  columns: PgAdminColumn[];
  rows: Array<Record<string, unknown>>;
}

export interface PgAdminExportPayload {
  export_version: 'pg-admin-v1';
  exported_at: string;
  dataset_id: string;
  schema_version: string;
  book_ids?: string[];
  books?: PgAdminBookSummary[];
  tables: Record<string, PgAdminExportTable>;
}

export interface ApiErrorResponse {
  error: string;
}
