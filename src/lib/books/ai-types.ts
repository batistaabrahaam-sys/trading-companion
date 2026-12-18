export interface BookReference {
  page: number;
  quote: string | null;
  /** "quote": the quote was found literally in a passage that was sent; "page": only the page matches */
  verified: "quote" | "page";
}

export interface BookAnswer {
  from_book: {
    status: "found" | "partial" | "not_found" | "no_text";
    explanation: string;
    references: BookReference[];
  };
  assistant_explanation: string;
  example: string | null;
  suggested_questions: string[];
}
