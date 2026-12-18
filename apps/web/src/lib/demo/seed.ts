import { DEMO_USER_ID as U } from "./index";

type Row = Record<string, any>;
const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const date = (n: number) => day(n).slice(0, 10);

/** A fictional applicant. Nothing here is real data. */
export function seed(): Record<string, Row[]> {
  return {
    profiles: [{
      user_id: U, full_name: "Priya Sharma", email: "priya.sharma@example.com", phone: "+44 7700 900123",
      location: "London, United Kingdom", headline: "Senior backend engineer, payments",
      summary: "Backend engineer with six years of experience building payment systems.",
      links: { linkedin: "https://linkedin.com/in/priya-sharma-demo", github: "https://github.com/priya-demo" },
    }],
    experiences: [
      { id: "00000000-0000-4000-8000-e00000000001", user_id: U, company: "Acme Payments", title: "Senior Engineer", location: "London", start_date: "2021-03", end_date: null, is_current: true, description: null,
        bullets: ["Led a team of 5 engineers to migrate the checkout service to Kubernetes", "Reduced payment failures by 18% by introducing idempotency keys"], provenance: "verified", source_document_id: "00000000-0000-4000-8000-f00000000001" },
      { id: "00000000-0000-4000-8000-e00000000002", user_id: U, company: "Beta Labs", title: "Software Engineer", location: "Bengaluru", start_date: "2018-06", end_date: "2021-02", is_current: false, description: null,
        bullets: ["Built a Python data pipeline processing 2M events per day"], provenance: "user_provided", source_document_id: null },
      // Pending review: imported from a CV, ignored by the answer engine until confirmed.
      { id: "00000000-0000-4000-8000-e00000000003", user_id: U, company: "Gamma Studio", title: "Intern", location: "Delhi", start_date: "2017-05", end_date: "2017-08", is_current: false, description: null,
        bullets: ["Built an internal dashboard in React"], provenance: "ai_suggested", source_document_id: "00000000-0000-4000-8000-f00000000003" },
    ],
    education: [
      { id: "00000000-0000-4000-8000-d00000000001", user_id: U, institution: "University of Delhi", degree: "BSc", field_of_study: "Computer Science", start_date: "2014", end_date: "2018", grade: "First class", description: null, provenance: "verified", source_document_id: "00000000-0000-4000-8000-f00000000002" },
    ],
    skills: [
      { id: "00000000-0000-4000-8000-500000000001", user_id: U, name: "Python", category: null, years_experience: 7, provenance: "user_provided", source_document_id: null },
      { id: "00000000-0000-4000-8000-500000000002", user_id: U, name: "Kubernetes", category: null, years_experience: null, provenance: "user_provided", source_document_id: null },
      { id: "00000000-0000-4000-8000-500000000003", user_id: U, name: "PostgreSQL", category: null, years_experience: 5, provenance: "user_provided", source_document_id: null },
      { id: "00000000-0000-4000-8000-500000000004", user_id: U, name: "Go", category: null, years_experience: null, provenance: "ai_suggested", source_document_id: "00000000-0000-4000-8000-f00000000003" },
      { id: "00000000-0000-4000-8000-500000000005", user_id: U, name: "React", category: null, years_experience: null, provenance: "ai_suggested", source_document_id: "00000000-0000-4000-8000-f00000000003" },
    ],
    projects: [
      { id: "00000000-0000-4000-8000-a00000000001", user_id: U, name: "Open-source idempotency library", role: "Maintainer", url: null, description: "A small library for safe request retries.", bullets: ["Adopted by three internal services"], technologies: ["Python", "PostgreSQL"], provenance: "user_provided", source_document_id: null },
    ],
    achievements: [
      { id: "00000000-0000-4000-8000-c00000000001", user_id: U, title: "Engineering excellence award", description: "Recognised for the checkout migration.", kind: "award", date: "2023", provenance: "user_provided", source_document_id: null },
    ],
    saved_answers: [
      { id: "00000000-0000-4000-8000-b00000000001", user_id: U, question: "Why are you leaving your current role?", question_type: "open_ended", answer: "I want to work on larger scale systems.", provenance: "user_provided" },
    ],
    user_preferences: [{
      user_id: U, work_authorization: { "United Kingdom": "Yes", requires_sponsorship: false },
      salary_expectation: null, notice_period: "1 month", willing_to_relocate: null, eeo: {},
    }],
    documents: [
      { id: "00000000-0000-4000-8000-f00000000003", user_id: U, kind: "cv", filename: "priya-sharma-cv.pdf", mime_type: "application/pdf", storage_path: `${U}/cv.pdf`, extracted_text: null, created_at: day(3) },
    ],
    cv_versions: [], jobs: [], application_answers: [],
    applications: [
      { id: "00000000-0000-4000-8000-900000000001", user_id: U, job_id: null, company: "Stripe", job_title: "Staff Engineer, Payments", url: "https://example.com/jobs/1", status: "interview", applied_at: date(9), cv_version_id: null, notes: null, created_at: day(10), updated_at: day(2) },
      { id: "00000000-0000-4000-8000-900000000002", user_id: U, job_id: null, company: "Monzo", job_title: "Senior Backend Engineer", url: "https://example.com/jobs/2", status: "applied", applied_at: date(6), cv_version_id: null, notes: null, created_at: day(7), updated_at: day(6) },
      { id: "00000000-0000-4000-8000-900000000003", user_id: U, job_id: null, company: "Wise", job_title: "Platform Engineer", url: "https://example.com/jobs/3", status: "applied", applied_at: date(4), cv_version_id: null, notes: null, created_at: day(5), updated_at: day(4) },
      { id: "00000000-0000-4000-8000-900000000004", user_id: U, job_id: null, company: "Revolut", job_title: "Backend Engineer", url: "https://example.com/jobs/4", status: "rejected", applied_at: date(20), cv_version_id: null, notes: null, created_at: day(21), updated_at: day(12) },
      { id: "00000000-0000-4000-8000-900000000005", user_id: U, job_id: null, company: "Checkout.com", job_title: "Senior Software Engineer", url: "https://example.com/jobs/5", status: "draft", applied_at: null, cv_version_id: null, notes: null, created_at: day(1), updated_at: day(1) },
      { id: "00000000-0000-4000-8000-900000000006", user_id: U, job_id: null, company: "GoCardless", job_title: "Staff Engineer", url: "https://example.com/jobs/6", status: "offer", applied_at: date(30), cv_version_id: null, notes: null, created_at: day(31), updated_at: day(0.5) },
    ],
  };
}
