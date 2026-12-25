import { MessageSquare } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

const FEEDBACK_FORM_URL = "https://forms.gle/o328MGLd7qo1xKXY9";

/** Link to the feedback form. It opens a new tab, so the user does not lose the Batch. */
export function FeedbackLink() {
  return (
    <a
      href={FEEDBACK_FORM_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={buttonVariants({ variant: "outline" })}
    >
      <MessageSquare aria-hidden />
      {/* Narrow screens show only the icon. */}
      <span className="max-sm:sr-only">Feedback</span>
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
