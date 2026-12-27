import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CreateMeetingDialog } from "@/components/CreateMeetingDialog";
import { FeedbackForm } from "@/components/FeedbackForm";
import { JoinMeetingForm } from "@/components/JoinMeetingForm";
import { api } from "@/lib/api";
import { formatClock, formatDuration, greeting, initials } from "@/lib/format";
import { parseMeetingCode, safeRedirect } from "@/lib/meeting-link";

const navigate = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));

const show = (ui: React.ReactNode) =>
  render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

beforeEach(() => {
  navigate.mockReset();
  vi.restoreAllMocks();
});

describe("helpers", () => {
  it("reads codes from links, codes, and sloppy typing", () => {
    expect(parseMeetingCode("https://x.app/m/bcdf-ghjk-mnpq?a=1")).toBe("bcdf-ghjk-mnpq");
    expect(parseMeetingCode(" BCDF ghjk mnpq ")).toBe("bcdf-ghjk-mnpq");
    expect(parseMeetingCode("bcdf-ghjk")).toBeNull();
    expect(parseMeetingCode("https://x.app/m/bcdf-ghjk-mnpqr")).toBeNull();
  });

  it("never redirects to another site after sign-in", () => {
    expect(safeRedirect("/m/bcdf-ghjk-mnpq")).toBe("/m/bcdf-ghjk-mnpq");
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", undefined, 3]) {
      expect(safeRedirect(bad)).toBe("/dashboard");
    }
  });

  it("greets by the local time of day", () => {
    const at = (hour: number) => greeting(new Date(2026, 0, 5, hour));
    expect([5, 11].map(at)).toEqual(["Good morning", "Good morning"]);
    expect([12, 17].map(at)).toEqual(["Good afternoon", "Good afternoon"]);
    expect([18, 23, 0, 4].map(at)).toEqual(Array(4).fill("Good evening"));
  });

  it("formats", () => {
    expect([formatClock(75), formatClock(3675)]).toEqual(["1:15", "1:01:15"]);
    expect([formatDuration(20), formatDuration(3900)]).toEqual(["Under a minute", "1 h 5 min"]);
    expect(initials("ada  lovelace king")).toBe("AL");
  });
});

describe("JoinMeetingForm", () => {
  it("explains a bad code, then opens a good one", async () => {
    const user = userEvent.setup();
    show(<JoinMeetingForm />);
    const input = screen.getByLabelText(/Join with a link/);
    await user.type(input, "hello{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent("Paste an invitation link");
    expect(input).toBeInvalid();
    await user.clear(input);
    await user.type(input, "bcdfghjkmnpq{Enter}");
    expect(navigate).toHaveBeenCalledWith({ to: "/m/$code", params: { code: "bcdf-ghjk-mnpq" } });
  });
});

describe("CreateMeetingDialog", () => {
  it("makes interviews private by default and sends clean questions", async () => {
    const create = vi
      .spyOn(api, "createMeeting")
      .mockResolvedValue({ code: "bcdf-ghjk-mnpq", scheduledFor: null } as never);
    const user = userEvent.setup();
    show(
      <CreateMeetingDialog type="meeting">
        <button type="button">open</button>
      </CreateMeetingDialog>,
    );
    await user.click(screen.getByText("open"));
    expect(screen.getByRole("switch")).not.toBeChecked();
    await user.click(screen.getByRole("radio", { name: /Interview/ }));
    expect(screen.getByRole("switch")).toBeChecked();
    await user.type(screen.getByLabelText("Position"), "Engineer");
    await user.type(screen.getByLabelText(/Questions/), " One {Enter}{Enter}Two");
    await user.click(screen.getByRole("button", { name: "Create and open" }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(create.mock.calls[0]![0]).toMatchObject({
      type: "interview",
      isPrivate: true,
      position: "Engineer",
      durationMinutes: 45,
      questions: ["One", "Two"],
    });
  });
});

describe("FeedbackForm", () => {
  it("asks for every score before saving", async () => {
    const save = vi.spyOn(api, "saveFeedback").mockResolvedValue({} as never);
    const user = userEvent.setup();
    show(<FeedbackForm code="bcdf-ghjk-mnpq" feedback={null} />);
    await user.click(screen.getByRole("button", { name: "Save feedback" }));
    expect(await screen.findAllByText("Choose a score")).toHaveLength(3);
    expect(save).not.toHaveBeenCalled();
    for (const radio of screen.getAllByRole("radio", { name: "4" })) await user.click(radio);
    await user.click(screen.getByRole("radio", { name: "Yes" }));
    await user.click(screen.getByRole("button", { name: "Save feedback" }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith("bcdf-ghjk-mnpq", {
        technical: 4,
        problemSolving: 4,
        communication: 4,
        recommendation: "yes",
        summary: "",
      }),
    );
  });
});
