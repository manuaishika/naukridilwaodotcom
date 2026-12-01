import { describe, expect, it } from "vitest";
import { checkGrounding } from "../src/grounding.js";

const src = ["Led a team of 5 engineers to migrate the checkout service to Kubernetes at Acme Payments"];

describe("checkGrounding", () => {
  it("passes claims that are in the evidence", () => {
    const r = checkGrounding("At Acme Payments I led a team of five engineers and migrated checkout to Kubernetes.", src);
    expect(r.ungrounded).toEqual([]);
  });

  it("flags invented numbers", () => {
    const r = checkGrounding("I led 12 engineers and cut costs by 40%.", src);
    expect(r.ungrounded).toEqual(expect.arrayContaining(["12", "40%"]));
  });

  it("flags invented employers and tools", () => {
    const r = checkGrounding("At Google I used Terraform to lead a team.", src);
    expect(r.ungrounded).toEqual(expect.arrayContaining(["Google", "Terraform"]));
  });

  it("does not flag the first word of a sentence", () => {
    const r = checkGrounding("Leading the team taught me a lot. Working with Kubernetes helped.", src);
    expect(r.ungrounded).toEqual([]);
  });

  it("accepts words supplied by the question or job context", () => {
    const r = checkGrounding("At Acme Payments I used Kubernetes, which is relevant to Stripe.", [...src, "Stripe"]);
    expect(r.ungrounded).toEqual([]);
  });
});
