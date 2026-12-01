import { z } from "zod";

/**
 * Provenance of a fact about the applicant.
 *  - verified:      confirmed by the user AND backed by an uploaded supporting document
 *  - user_provided: typed or confirmed by the user
 *  - ai_suggested:  extracted/suggested by AI, not yet accepted. NEVER used as evidence.
 */
export const ProvenanceSchema = z.enum(["verified", "user_provided", "ai_suggested"]);
export type Provenance = z.infer<typeof ProvenanceSchema>;

const base = {
  id: z.string(),
  provenance: ProvenanceSchema,
  sourceDocumentId: z.string().nullish(),
};

export const ExperienceSchema = z.object({
  ...base,
  company: z.string(),
  title: z.string(),
  location: z.string().nullish(),
  startDate: z.string().nullish(),
  endDate: z.string().nullish(),
  isCurrent: z.boolean().default(false),
  description: z.string().nullish(),
  bullets: z.array(z.string()).default([]),
});
export type Experience = z.infer<typeof ExperienceSchema>;

export const EducationSchema = z.object({
  ...base,
  institution: z.string(),
  degree: z.string().nullish(),
  fieldOfStudy: z.string().nullish(),
  startDate: z.string().nullish(),
  endDate: z.string().nullish(),
  grade: z.string().nullish(),
  description: z.string().nullish(),
});
export type Education = z.infer<typeof EducationSchema>;

export const SkillSchema = z.object({
  ...base,
  name: z.string(),
  category: z.string().nullish(),
  yearsExperience: z.number().nullish(),
});
export type Skill = z.infer<typeof SkillSchema>;

export const ProjectSchema = z.object({
  ...base,
  name: z.string(),
  role: z.string().nullish(),
  url: z.string().nullish(),
  description: z.string().nullish(),
  bullets: z.array(z.string()).default([]),
  technologies: z.array(z.string()).default([]),
});
export type Project = z.infer<typeof ProjectSchema>;

export const AchievementSchema = z.object({
  ...base,
  title: z.string(),
  description: z.string().nullish(),
  kind: z.string().nullish(),
  date: z.string().nullish(),
});
export type Achievement = z.infer<typeof AchievementSchema>;

export const SavedAnswerSchema = z.object({
  id: z.string(),
  provenance: ProvenanceSchema,
  question: z.string(),
  questionType: z.string().nullish(),
  answer: z.string(),
});
export type SavedAnswer = z.infer<typeof SavedAnswerSchema>;

export const ContactSchema = z.object({
  fullName: z.string().nullish(),
  firstName: z.string().nullish(),
  lastName: z.string().nullish(),
  email: z.string().nullish(),
  phone: z.string().nullish(),
  location: z.string().nullish(),
  headline: z.string().nullish(),
  summary: z.string().nullish(),
  links: z.record(z.string(), z.string()).default({}),
});
export type Contact = z.infer<typeof ContactSchema>;

/** Answers to sensitive questions. Used only when explicitly set by the user. */
export const PreferencesSchema = z.object({
  /** e.g. { "United States": "yes" } or { "requires_sponsorship": "no" } */
  workAuthorization: z.record(z.string(), z.string()).default({}),
  requiresSponsorship: z.boolean().nullish(),
  salaryExpectation: z.string().nullish(),
  noticePeriod: z.string().nullish(),
  willingToRelocate: z.boolean().nullish(),
  /** gender, ethnicity, veteran, disability ... only user-entered values */
  eeo: z.record(z.string(), z.string()).default({}),
});
export type Preferences = z.infer<typeof PreferencesSchema>;

export const CareerProfileSchema = z.object({
  contact: ContactSchema,
  experiences: z.array(ExperienceSchema).default([]),
  education: z.array(EducationSchema).default([]),
  skills: z.array(SkillSchema).default([]),
  projects: z.array(ProjectSchema).default([]),
  achievements: z.array(AchievementSchema).default([]),
  savedAnswers: z.array(SavedAnswerSchema).default([]),
  preferences: PreferencesSchema.default({
    workAuthorization: {},
    eeo: {},
  }),
});
export type CareerProfile = z.infer<typeof CareerProfileSchema>;

/** A retrievable unit of career evidence. */
export interface EvidenceItem {
  id: string;
  kind: "experience" | "education" | "skill" | "project" | "achievement" | "saved_answer" | "summary";
  /** Short human label shown in the UI, e.g. "Acme Corp — Team Lead". */
  label: string;
  /** Full text the model may rely on and the grounding check compares against. */
  text: string;
  provenance: Exclude<Provenance, "ai_suggested">;
  tags: string[];
}

export type Confidence = "high" | "medium" | "low" | "none";
