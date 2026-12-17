export const feedbackKey = "aeslux-feedback";

export interface CustomerFeedback {
  name: string;
  company: string;
  message: string;
  rating: number | string;
  date: string;
}

export function getFeedback(): CustomerFeedback[] {
  const stored = JSON.parse(localStorage.getItem(feedbackKey) || "[]");
  return Array.isArray(stored) ? stored : [];
}
