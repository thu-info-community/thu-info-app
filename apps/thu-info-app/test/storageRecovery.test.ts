import {afterEach, beforeEach, expect, jest, test} from "@jest/globals";
import {configureStore} from "@reduxjs/toolkit";
import {persistReducer, persistStore} from "redux-persist";
import {createStorageRecovery} from "../src/redux/storageRecovery";
import {authReducer} from "../src/redux/slices/auth";
import {credentialsReducer} from "../src/redux/slices/credentials";
// The global Jest setup disables writes. Exercise the real persist queue here.
jest.unmock("redux-persist/lib/createPersistoid");

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

const start = (read: (key: string) => Promise<string | null>) => {
	let decide!: (retry: boolean) => void;
	const prompt = jest.fn(() => new Promise<boolean>((resolve) => { decide = resolve; }));
	const recovery = createStorageRecovery(prompt);
	const storage = {
		getItem: jest.fn(read),
		setItem: jest.fn(async (_key: string, _value: string) => {}),
		removeItem: jest.fn(async () => {}),
	};
	const options = {...recovery.persistOptions, storage};
	const store = configureStore({
		reducer: {
			auth: persistReducer({...options, key: "auth"}, authReducer),
			credentials: persistReducer({...options, key: "credentials"}, credentialsReducer),
		},
		middleware: (defaults) => defaults({serializableCheck: false}),
	});
	const persistor = persistStore(store);
	return {store, persistor, prompt, storage, answer: (retry: boolean) => decide(retry)};
};

const saved = JSON.stringify({fingerprint: JSON.stringify("original"), userId: JSON.stringify("test")});

test("both failed reads wait past the timeout and share a retry prompt", async () => {
	let failed = true;
	const app = start(async (key) => {
		if (failed) throw new Error("unavailable");
		return key === "persist:auth" ? saved : null;
	});
	await jest.advanceTimersByTimeAsync(8000);
	expect(app.prompt).toHaveBeenCalledTimes(1);
	expect(app.persistor.getState().bootstrapped).toBe(false);
	await app.persistor.flush();
	expect(app.storage.setItem).not.toHaveBeenCalled();
	failed = false;
	app.answer(true);
	await jest.advanceTimersByTimeAsync(100);
	expect(app.persistor.getState().bootstrapped).toBe(true);
	expect(app.store.getState().auth.fingerprint).toBe("original");
	expect(app.storage.getItem).toHaveBeenCalledTimes(4);
});

test("retry can repeat and giving up restores defaults only for the failed slice", async () => {
	const app = start(async (key) => key === "persist:auth" ? "invalid" : JSON.stringify({dormPassword: JSON.stringify("saved")}));
	await jest.advanceTimersByTimeAsync(100);
	app.answer(true);
	await jest.advanceTimersByTimeAsync(100);
	expect(app.prompt).toHaveBeenCalledTimes(2);
	await app.persistor.flush();
	expect(app.storage.setItem).not.toHaveBeenCalledWith("persist:auth", expect.anything());
	app.answer(false);
	await jest.advanceTimersByTimeAsync(100);
	expect(app.persistor.getState().bootstrapped).toBe(true);
	expect(app.store.getState().auth.userId).toBe("");
	expect(app.store.getState().credentials.dormPassword).toBe("saved");
	await app.persistor.flush();
	expect(app.storage.setItem).toHaveBeenCalledWith("persist:auth", expect.anything());
	expect(app.storage.removeItem).not.toHaveBeenCalled();
});

test("slow successful reads and missing entries need no prompt", async () => {
	const app = start(async (key) => {
		await new Promise((resolve) => setTimeout(resolve, 8000));
		return key === "persist:auth" ? saved : null;
	});
	await jest.advanceTimersByTimeAsync(8100);
	expect(app.prompt).not.toHaveBeenCalled();
	expect(app.store.getState().auth.fingerprint).toBe("original");
});

test("giving up during migration suppresses further prompts but still attempts reads", async () => {
	const prompt = jest.fn(async () => false);
	const recovery = createStorageRecovery(prompt);
	const failure = new Error("unavailable");
	const read = jest.fn(async () => { throw failure; });
	await expect(recovery.run(read)).rejects.toBe(failure);
	await expect(recovery.run(read)).rejects.toBe(failure);
	expect(read).toHaveBeenCalledTimes(2);
	expect(prompt).toHaveBeenCalledTimes(1);
});
