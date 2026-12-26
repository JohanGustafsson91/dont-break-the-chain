import { afterEach, describe, it, expect, vi, onTestFinished } from "vitest";
import * as firestore from "firebase/firestore";
import type { DocumentReference, DocumentSnapshot, QuerySnapshot } from "firebase/firestore";
import { addHabit, getAllHabits, saveHabitOrder, startHabitOver } from "./habitService";
import { setLanguageSetting } from "../i18n/i18n";

vi.mock("firebase/firestore");

const mockAuth = vi.hoisted(() => ({
  currentUser: { uid: "user-1" } as { uid: string } | null,
}));

vi.mock("./firebaseService", () => ({
  auth: mockAuth,
  db: {},
}));

const firestoreDoc = (id: string, data: object) =>
  ({ id, data: () => data }) as unknown as DocumentSnapshot;

describe("habitService - goals stored in Firestore", () => {
  afterEach(() => {
    mockAuth.currentUser = { uid: "user-1" };
  });

  it("should treat habits saved before goals existed as daily and save new habits as daily", async () => {
    vi.mocked(firestore.getDocs).mockResolvedValue({
      docs: [
        firestoreDoc("legacy", { name: "Old habit", description: "", streak: [] }),
        firestoreDoc("weekly", {
          name: "Gym",
          description: "",
          goal: { type: "weekly", times: 3 },
          streak: [],
        }),
      ],
    } as unknown as QuerySnapshot);

    const habits = await getAllHabits();

    expect(habits.map((h) => h.goal)).toEqual([
      { type: "daily" },
      { type: "weekly", times: 3 },
    ]);

    vi.mocked(firestore.addDoc).mockResolvedValue({ id: "new" } as DocumentReference);

    await addHabit();

    const [, savedHabit] = vi.mocked(firestore.addDoc).mock.calls[0];
    expect(savedHabit).toMatchObject({ goal: { type: "daily" }, author: "user-1" });
  });

  it("should name a new habit in the language the app is in", async () => {
    vi.mocked(firestore.addDoc).mockClear().mockResolvedValue({ id: "new" } as DocumentReference);
    setLanguageSetting("sv");
    onTestFinished(() => setLanguageSetting("auto"));

    await addHabit();

    expect(vi.mocked(firestore.addDoc).mock.calls[0][1]).toMatchObject({ name: "Ny vana" });
  });

  it("should refuse to read or create habits without a signed-in user", async () => {
    mockAuth.currentUser = null;
    vi.mocked(firestore.addDoc).mockClear();

    await expect(getAllHabits()).rejects.toThrow("Not signed in");
    await expect(addHabit()).rejects.toThrow("Not signed in");
    expect(firestore.addDoc).not.toHaveBeenCalled();
  });

  it("should save when a habit was started over, and read it back", async () => {
    const restartedAt = new Date("2025-02-15T20:00:00Z");
    vi.mocked(firestore.updateDoc).mockResolvedValue();

    await startHabitOver("run", restartedAt);

    const saved = vi.mocked(firestore.updateDoc).mock.calls[0][1] as unknown as object;
    expect(saved).toEqual({ restartedAt: restartedAt.getTime() });

    vi.mocked(firestore.getDocs).mockResolvedValue({
      docs: [
        firestoreDoc("run", { name: "Run", description: "", streak: [], order: 0, ...saved }),
        firestoreDoc("read", { name: "Read", description: "", streak: [], order: 1 }),
      ],
    } as unknown as QuerySnapshot);
    expect((await getAllHabits()).map((h) => h.restartedAt)).toEqual([restartedAt, undefined]);
  });

  it("should return habits in the user's order and save only the given places", async () => {
    vi.mocked(firestore.getDocs).mockResolvedValue({
      docs: [
        firestoreDoc("new", { name: "New", description: "", streak: [], createdAt: 1_800_000_000_000 }),
        firestoreDoc("second", { name: "Second", description: "", streak: [], order: 1 }),
        firestoreDoc("first", { name: "First", description: "", streak: [], order: 0 }),
      ],
    } as unknown as QuerySnapshot);

    expect((await getAllHabits()).map((h) => h.id)).toEqual(["first", "second", "new"]);

    const batch = { update: vi.fn(), commit: vi.fn().mockResolvedValue(undefined) };
    vi.mocked(firestore.writeBatch).mockReturnValue(batch as unknown as firestore.WriteBatch);
    vi.mocked(firestore.doc).mockImplementation((_db, _collection, id) => ({ id }) as unknown as DocumentReference);

    await saveHabitOrder([{ id: "new", order: 2 }]);

    expect(batch.update).toHaveBeenCalledExactlyOnceWith({ id: "new" }, { order: 2 });
    expect(batch.commit).toHaveBeenCalledOnce();
  });
});
