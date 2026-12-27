/**
 * Question classification. Pure and deterministic: no LLM involved, so the
 * decision about whether a field may be auto-answered is auditable and testable.
 */

export type QuestionType =
  // direct profile fields
  | "full_name" | "first_name" | "last_name" | "email" | "phone"
  | "location" | "city" | "country"
  | "linkedin" | "github" | "portfolio" | "website"
  | "current_company" | "current_title"
  | "years_experience" | "school"
  // sensitive: only an explicit user-saved value may be used
  | "work_authorization" | "sponsorship" | "salary" | "notice_period" | "relocation"
  | "eeo_gender" | "eeo_ethnicity" | "eeo_veteran" | "eeo_disability"
  | "criminal_record" | "consent"
  // open-ended: evidence-backed generation
  | "behavioral_leadership" | "behavioral_teamwork" | "behavioral_conflict"
  | "behavioral_failure" | "behavioral_challenge" | "behavioral_achievement"
  | "behavioral_initiative"
  | "motivation_company" | "motivation_role" | "strengths" | "weaknesses"
  | "about_you" | "skills_experience" | "cover_letter" | "additional_info"
  // open-ended, research/fellowship applications
  | "research_project" | "research_proposal" | "field_opinion" | "interest_keywords" | "mentor_choice"
  | "open_ended"
  // not answerable from a career profile
  | "referral_source" | "file_upload" | "unknown";

export type Strategy = "direct" | "sensitive" | "open_ended" | "skip";

export interface Classification {
  type: QuestionType;
  strategy: Strategy;
  /** how sure the rules are; 'low' means the generic fallback was used */
  certainty: "high" | "low";
}

export interface FieldHints {
  /** html input type or "textarea" | "select" | "radio" | "checkbox" | "file" */
  inputType?: string;
  /** name/id/autocomplete attribute text, used as a secondary signal */
  nameHint?: string;
}

interface Rule {
  type: QuestionType;
  strategy: Strategy;
  test: RegExp;
}

const norm = (s: string) =>
  s.toLowerCase().replace(/[*_]/g, " ").replace(/\s+/g, " ").trim();

// Order matters: sensitive and long-form rules are checked before short direct ones.
const RULES: Rule[] = [
  // ---- legal statements first: they often mention salary, criminal history, visas, etc.
  { type: "consent", strategy: "sensitive", test: /\bi (hereby )?(agree|consent|acknowledge|certify|confirm|accept|authori[sz]e|understand)\b|you (confirm|agree|certify|acknowledge) that/ },

  // ---- sensitive
  { type: "work_authorization", strategy: "sensitive", test: /(authori[sz]ed|legally|eligible|right|permit|permission|visa status).{0,40}(work|employment)|work (authori[sz]ation|permit|eligibility|status)|work in the (u\.?s|united states|uk|eu|country)/ },
  { type: "sponsorship", strategy: "sensitive", test: /sponsor/ },
  { type: "salary", strategy: "sensitive", test: /salary|compensation|expected pay|pay expectation|desired (pay|rate)|hourly rate|expected ctc|current ctc/ },
  { type: "notice_period", strategy: "sensitive", test: /notice period|available to start|start date|earliest.{0,15}start|when can you start|availability to start/ },
  { type: "relocation", strategy: "sensitive", test: /relocat/ },
  { type: "eeo_gender", strategy: "sensitive", test: /\bgender\b|\bsex\b|pronoun/ },
  { type: "eeo_ethnicity", strategy: "sensitive", test: /ethnic|\brace\b|racial|hispanic|latino/ },
  { type: "eeo_veteran", strategy: "sensitive", test: /veteran|military service/ },
  { type: "eeo_disability", strategy: "sensitive", test: /disabilit|handicap/ },
  { type: "criminal_record", strategy: "sensitive", test: /convict|criminal|felony|background check/ },
  { type: "consent", strategy: "sensitive", test: /i (agree|consent|acknowledge|certify|confirm|accept)|terms (and|&) conditions|privacy (policy|notice)|data (processing|protection)|gdpr|read and (understood|agree)/ },

  // ---- research / fellowship applications (long, specific prompts: check before the generic rules)
  { type: "mentor_choice", strategy: "open_ended", test: /\bmentors?\b.*(work with|prefer|choose|select)|who would you like to work with|preferred (mentor|supervisor|advisor|host)/ },
  { type: "interest_keywords", strategy: "open_ended", test: /keywords?\b/ },
  { type: "research_proposal", strategy: "open_ended", test: /(research (question|problem|idea|direction)|problem).{0,60}(excited|like|want|hope|interested).{0,30}(work|pursue|explore|tackle)|what would you (like to )?(work on|research)|research (proposal|statement|interests)/ },
  { type: "field_opinion", strategy: "open_ended", test: /(recent|latest) (advance|paper|development|breakthrough|result|work)|(advance|paper|trend).{0,60}(most )?(exciting|interesting|surprising)/ },
  { type: "research_project", strategy: "open_ended", test: /(research|favou?rite|best|most (exciting|important|significant)).{0,40}project|project.{0,80}(most )?(exciting|important|proud)/ },

  // ---- open-ended: behavioural
  { type: "behavioral_leadership", strategy: "open_ended", test: /leadership|led a team|lead a team|managed a team|took the lead|leader\b/ },
  { type: "behavioral_conflict", strategy: "open_ended", test: /conflict|disagree|difficult (coworker|colleague|stakeholder|person)|push ?back/ },
  { type: "behavioral_failure", strategy: "open_ended", test: /\bfail(ed|ure)?\b|mistake|setback|went wrong/ },
  { type: "behavioral_teamwork", strategy: "open_ended", test: /teamwork|team player|collaborat|worked (with|in) a team|cross-functional/ },
  { type: "behavioral_challenge", strategy: "open_ended", test: /challenge|difficult (situation|problem|project)|overcame|obstacle|problem[- ]solving/ },
  { type: "behavioral_achievement", strategy: "open_ended", test: /accomplish|proudest|achievement|biggest (win|success)|most proud|impact/ },
  { type: "behavioral_initiative", strategy: "open_ended", test: /initiative|went above and beyond|on your own|proactive/ },
  { type: "behavioral_leadership", strategy: "open_ended", test: /\btell us about a time\b.*\blead/ },

  // ---- open-ended: motivation & self
  { type: "motivation_company", strategy: "open_ended", test: /why (do you want|would you like|are you interested|are you applying).{0,40}(work|join|company|us|here|organi[sz]ation)|why (us|this company|[a-z0-9 .&-]{2,30}\?)|interest(ed)? in (our|the) company|what attracts you to/ },
  { type: "motivation_role", strategy: "open_ended", test: /why (are you|do you).{0,30}(role|position|job|opportunity)|interest(ed)? in (this|the) (role|position|job)|what interests you about/ },
  { type: "weaknesses", strategy: "open_ended", test: /weakness|area (for|of) improvement|improve(ment)? on/ },
  { type: "strengths", strategy: "open_ended", test: /strength|what (are you|makes you) (good|best)|why should we (hire|choose|select)/ },
  { type: "cover_letter", strategy: "open_ended", test: /cover letter|letter of (motivation|interest)|personal statement/ },
  { type: "about_you", strategy: "open_ended", test: /tell us about yourself|about yourself|introduce yourself|professional summary|brief (bio|introduction)|who are you/ },
  { type: "skills_experience", strategy: "open_ended", test: /(describe|explain|tell us|detail|share).{0,40}(experience|expertise|background|knowledge|proficiency).{0,40}|experience (with|in|using)|familiar(ity)? with|how have you (used|applied)|proficien/ },
  { type: "additional_info", strategy: "open_ended", test: /additional (information|info|comments|details)|anything else|other (comments|information)|is there anything/ },

  // ---- not answerable
  { type: "referral_source", strategy: "skip", test: /how did you (hear|find|learn)|referral source|where did you (hear|find)|referred by|source of application/ },

  // ---- direct profile fields
  { type: "years_experience", strategy: "direct", test: /(how many )?years?.{0,20}(of )?(professional |relevant |work |total )?experience|total experience|years of experience/ },
  { type: "first_name", strategy: "direct", test: /^(legal )?(first|given|preferred) name$|^first name|given name|forename/ },
  { type: "last_name", strategy: "direct", test: /^(legal )?(last|family|sur) ?name|family name|surname/ },
  { type: "school", strategy: "direct", test: /^(school|university|college|institution)\b|(enter|name of) (the |your )?(school|university|college)/ },
  { type: "email", strategy: "direct", test: /e-?mail/ },
  { type: "phone", strategy: "direct", test: /phone|mobile|telephone|contact number|cell/ },
  { type: "linkedin", strategy: "direct", test: /linked ?in/ },
  { type: "github", strategy: "direct", test: /github/ },
  { type: "portfolio", strategy: "direct", test: /portfolio|personal (site|website)|behance|dribbble/ },
  { type: "website", strategy: "direct", test: /\bwebsite\b|\burl\b|web ?site|homepage|\blink\b/ },
  { type: "current_company", strategy: "direct", test: /current (company|employer|organi[sz]ation)|present employer|most recent (company|employer)/ },
  { type: "current_title", strategy: "direct", test: /current (job |position |role )?title|current (position|role)|most recent (job )?title|job title/ },
  { type: "full_name", strategy: "direct", test: /^(full |legal |your )?name$|full name|legal name|^name\b/ },
  { type: "country", strategy: "direct", test: /^country|country of residence|country\/region/ },
  { type: "city", strategy: "direct", test: /^city\b|^town\b|city of residence/ },
  { type: "location", strategy: "direct", test: /location|address|where (are you|do you) (based|live|located)|residence|current city/ },
];

/**
 * Fields the assistant must never complete, whoever supplied the value: agreements,
 * certifications and criminal-history declarations are the applicant's own act.
 */
export function mustAnswerYourself(label: string): boolean {
  const { type } = classifyQuestion(label);
  return type === "consent" || type === "criminal_record";
}

/** Classify a form field/question from its label text and optional hints. */
export function classifyQuestion(question: string, hints: FieldHints = {}): Classification {
  const text = norm(question);
  const hint = norm(hints.nameHint ?? "");

  if (hints.inputType === "file") {
    return { type: "file_upload", strategy: "skip", certainty: "high" };
  }

  for (const rule of RULES) {
    if (rule.test.test(text)) return { type: rule.type, strategy: rule.strategy, certainty: "high" };
  }

  // Secondary signal: autocomplete / name / id attribute when the label is uninformative.
  if (hint) {
    const fromHint = classifyByAutocomplete(hint);
    if (fromHint) return { type: fromHint, strategy: "direct", certainty: "high" };
    for (const rule of RULES) {
      if (rule.strategy !== "open_ended" && rule.test.test(hint)) {
        return { type: rule.type, strategy: rule.strategy, certainty: "low" };
      }
    }
  }

  // Free-form textarea or a long question: treat as open-ended, but flag low certainty.
  const looksOpen =
    hints.inputType === "textarea" || text.length > 60 || /\?\s*$/.test(question.trim());
  if (looksOpen) return { type: "open_ended", strategy: "open_ended", certainty: "low" };

  return { type: "unknown", strategy: "skip", certainty: "low" };
}

function classifyByAutocomplete(hint: string): QuestionType | null {
  const map: Record<string, QuestionType> = {
    "given-name": "first_name",
    "family-name": "last_name",
    name: "full_name",
    email: "email",
    tel: "phone",
    "address-level2": "city",
    country: "country",
    "country-name": "country",
    organization: "current_company",
    "organization-title": "current_title",
  };
  return map[hint] ?? null;
}
