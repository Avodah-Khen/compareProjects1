import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import toast from "react-hot-toast";
import API from "../../../../../api/api";
import DeveloperSupport from "../DeveloperSupport";

vi.mock("../../../../../api/api", () => ({ default: { post: vi.fn() } }));
vi.mock("react-hot-toast", () => ({ default: { error: vi.fn() } }));

const fill = async (u) => {
  await u.type(screen.getByLabelText("Full name"), "Asha");
  await u.type(screen.getByLabelText("Email address"), "asha@example.com");
  await u.selectOptions(screen.getByLabelText("Category"), "bug");
  await u.type(screen.getByLabelText("Message"), "Upload fails");
};
const send = (u) => u.click(screen.getByRole("button", { name: /Send Message/ }));

describe("DeveloperSupport", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends the message, and says so only once it was saved", async () => {
    const u = userEvent.setup({ delay: null });
    API.post.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({});
    render(<DeveloperSupport />);
    await fill(u);
    await send(u);
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.queryByText(/Message received/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Message")).toHaveValue("Upload fails");

    await send(u);
    expect(await screen.findByText(/Message received/)).toBeInTheDocument();
    expect(API.post).toHaveBeenLastCalledWith("/api/auth/support-messages", { name: "Asha", email: "asha@example.com", message: "Upload fails", topic: "bug" });
  });

  it("search and topics narrow the questions", async () => {
    const u = userEvent.setup({ delay: null });
    render(<DeveloperSupport />);
    const questions = () => screen.getAllByRole("button", { expanded: false }).length;
    expect(questions()).toBe(6);

    await u.click(screen.getByRole("button", { name: /Account & Access/ }));
    expect(questions()).toBe(1);

    await u.type(screen.getByRole("searchbox"), "rejected");
    expect(screen.getByRole("button", { name: /Why was my listing rejected/ })).toBeInTheDocument();
    await u.type(screen.getByRole("searchbox"), "zzz");
    expect(screen.getByRole("status")).toHaveTextContent("No answers match");
  });
});
