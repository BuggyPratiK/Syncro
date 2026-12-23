import { saveCommit, saveCommits } from "../../src/db/operations/commit.ops";
import { ddb } from "../../src/db/client";
import { EnrichedCommit } from "../../src/types/github.types";

jest.mock("../../src/db/client", () => ({
  ddb: {
    send: jest.fn(),
  },
}));

describe("commit.ops", () => {
  const mockCommit: EnrichedCommit = {
    id: "a81f23c9b42e1f6c3d8290456ae182736f45b2c1",
    tree_id: "tree123",
    distinct: true,
    message: "feat: add commit ops test",
    timestamp: "2026-10-15T00:00:00Z",
    url: "https://github.com/acme/syncro/commit/a81f23c",
    author: { name: "Pratik", email: "pratik@example.com" },
    committer: { name: "Pratik", email: "pratik@example.com" },
    added: ["file.ts"],
    removed: [],
    modified: [],
    additions: 10,
    deletions: 2,
    changedFiles: 1,
    allChangedFiles: ["file.ts"],
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("persists commit to DynamoDB with correct keys and fields", async () => {
    (ddb.send as jest.Mock).mockResolvedValueOnce({});

    await saveCommit("12345", "deliv-10", "main", mockCommit);

    expect(ddb.send).toHaveBeenCalledTimes(1);
    const callArgs = (ddb.send as jest.Mock).mock.calls[0][0];
    expect(callArgs.input.Item.PK).toBe("REPO#12345");
    expect(callArgs.input.Item.SK).toBe("COMMIT#deliv-10#a81f23c9b42e1f6c3d8290456ae182736f45b2c1");
    expect(callArgs.input.Item.short_sha).toBe("a81f23c");
    expect(callArgs.input.Item.author_name).toBe("Pratik");
    expect(JSON.stringify(callArgs.input.Item)).not.toContain("pratik@example.com");
  });

  it("cuts what would not fit in one item, and keeps the real file count", async () => {
    (ddb.send as jest.Mock).mockResolvedValue({});
    const paths = Array.from({ length: 5000 }, (_, i) => `src/${"d".repeat(200)}/${i}.ts`);

    await saveCommit("12345", "deliv-10", "main", {
      ...mockCommit,
      message: "m".repeat(1_000_000),
      changedFiles: paths.length,
      allChangedFiles: paths,
    });
    await saveCommit("12345", "deliv-10", "main", { ...mockCommit, allChangedFiles: ["é".repeat(4000)].concat(Array(200).fill("é".repeat(2000))) });

    const items = (ddb.send as jest.Mock).mock.calls.map((c) => c[0].input.Item);
    expect(items[0].changed_files).toEqual(paths.slice(0, 300));
    expect(items[0].files_changed).toBe(5000);
    for (const item of items) expect(Buffer.byteLength(JSON.stringify(item))).toBeLessThan(400_000);
  });

  describe("saveCommits", () => {
    const send = ddb.send as jest.Mock;
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ ...mockCommit, id: String(i).padStart(40, "0") }));
    const save = (n: number, remainingMs?: () => number) =>
      saveCommits("12345", "deliv-10", "main", many(n), "ws_1", remainingMs ? { remainingMs } : undefined);

    it("writes a large push in small groups", async () => {
      let open = 0;
      let most = 0;
      send.mockImplementation(async () => {
        most = Math.max(most, ++open);
        await new Promise((r) => setImmediate(r));
        open -= 1;
      });
      await save(60);
      expect(send).toHaveBeenCalledTimes(60);
      expect(most).toBe(25);
    });

    it("saves the other commits when one cannot be stored, and does not throw", async () => {
      send.mockResolvedValue({}).mockRejectedValueOnce(new Error("Item size has exceeded the maximum allowed size"));
      await expect(save(30)).resolves.toBeUndefined();
      expect(send).toHaveBeenCalledTimes(30);
    });

    it("stops when the invocation is running out of time", async () => {
      send.mockResolvedValue({});
      const remaining = [10_000, 1_000];
      await expect(save(60, () => remaining.shift() ?? 0)).resolves.toBeUndefined();
      expect(send).toHaveBeenCalledTimes(25);
    });
  });
});
