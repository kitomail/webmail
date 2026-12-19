import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MessageRecipientsLine } from "../message-details";
import type { Email } from "@/lib/jmap/types";

describe("kitomail: recipients line on the phone", () => {
  it("shows To: without the arrow before it (as on web1)", () => {
    const email = { to: [{ name: "", email: "a@example.org" }] } as unknown as Email;
    const { container } = render(<MessageRecipientsLine email={email} expanded={false} onToggle={() => {}} phone />);
    expect(screen.getByText("recipient_to_prefix")).toBeTruthy();
    expect(container.textContent).not.toContain("→");
  });
});
