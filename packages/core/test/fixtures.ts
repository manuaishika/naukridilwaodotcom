import type { CareerProfile } from "../src/types.js";

export const profile: CareerProfile = {
  contact: {
    fullName: "Priya Sharma",
    email: "priya@example.com",
    phone: "+44 7700 900123",
    location: "London, United Kingdom",
    summary: "Backend engineer with six years of experience building payment systems.",
    links: { linkedin: "https://linkedin.com/in/priyasharma", github: "https://github.com/priya" },
  },
  experiences: [
    {
      id: "e1", provenance: "verified", company: "Acme Payments", title: "Senior Engineer",
      startDate: "2021-03", endDate: null, isCurrent: true, description: null,
      bullets: [
        "Led a team of 5 engineers to migrate the checkout service to Kubernetes",
        "Reduced payment failures by 18% by introducing idempotency keys",
      ],
    },
    {
      id: "e2", provenance: "user_provided", company: "Beta Labs", title: "Software Engineer",
      startDate: "2018-06", endDate: "2021-02", isCurrent: false, description: null,
      bullets: ["Built a Python data pipeline processing 2M events per day"],
    },
    {
      // Unreviewed AI extraction: must never be used as evidence.
      id: "e3", provenance: "ai_suggested", company: "Phantom Corp", title: "CTO",
      startDate: "2010-01", endDate: "2012-01", isCurrent: false, description: null,
      bullets: ["Founded the company and raised $50M"],
    },
  ],
  education: [
    { id: "d1", provenance: "verified", institution: "University of Delhi", degree: "BSc", fieldOfStudy: "Computer Science", startDate: "2014", endDate: "2018" },
  ],
  skills: [
    { id: "s1", provenance: "user_provided", name: "Python", yearsExperience: 7 },
    { id: "s2", provenance: "user_provided", name: "Kubernetes" },
    { id: "s3", provenance: "ai_suggested", name: "Rust" },
  ],
  projects: [],
  achievements: [],
  savedAnswers: [
    { id: "a1", provenance: "user_provided", question: "Why are you leaving your current role?", answer: "I want to work on larger scale systems." },
  ],
  preferences: { workAuthorization: {}, eeo: {} },
};
