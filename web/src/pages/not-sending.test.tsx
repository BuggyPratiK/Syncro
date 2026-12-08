import type { RepoDto } from "@contracts";
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createFixtureApi } from "../dev/fixture-api";
import { renderApp } from "../test/render";

const WS = "ws_6f1c2d3e-4a5b-4c6d-8e7f-901234567890";

async function apiWithRepos(change: (repos: RepoDto[]) => RepoDto[]) {
  const api = createFixtureApi({ seeded: true });
  const real = await api.listRepos(WS);
  vi.spyOn(api, "listRepos").mockResolvedValue({ items: change(real.items) });
  return api;
}

describe("repositories that send nothing", () => {
  it("warns about an active repository without a destination", async () => {
    const api = await apiWithRepos((repos) =>
      repos.map((r) => ({ ...r, isActive: true, destinationId: undefined })),
    );
    renderApp({ path: "/repositories", api });
    expect((await screen.findAllByText("Not sending · no destination")).length).toBeGreaterThan(0);
    expect(screen.getByText(/active repositories send nothing/)).toBeInTheDocument();
  });

  it("says nothing extra for a paused repository", async () => {
    const api = await apiWithRepos((repos) =>
      repos.map((r) => ({ ...r, isActive: false, destinationId: undefined })),
    );
    renderApp({ path: "/repositories", api });
    await screen.findAllByText("Paused");
    expect(screen.queryByText(/Not sending/)).toBeNull();
    expect(screen.queryByText(/send nothing/)).toBeNull();
  });
});
