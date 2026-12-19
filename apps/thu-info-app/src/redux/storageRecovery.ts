import {getStoredState} from "redux-persist";
import type {PersistConfig, PersistedState} from "redux-persist";

// One recovery decision per prompt, shared by migration and both nested reducers.
export const createStorageRecovery = (askRetry: () => Promise<boolean>) => {
	let pending: Promise<boolean> | undefined;
	let abandoned = false;

	const run = async <T>(read: () => Promise<T>): Promise<T> => {
		for (;;) {
			try {
				return await read();
			} catch (error) {
				if (abandoned) throw error;
				pending ??= askRetry().then((retry) => {
					abandoned = !retry;
					pending = undefined;
					return retry;
				});
				if (!(await pending)) throw error;
			}
		}
	};

	return {
		run,
		persistOptions: {
			// The default timeout would rehydrate and write defaults under the alert.
			timeout: 0,
			getStoredState: <S>(config: PersistConfig<S>) =>
				run(() => getStoredState(config) as Promise<PersistedState>),
		},
	};
};
