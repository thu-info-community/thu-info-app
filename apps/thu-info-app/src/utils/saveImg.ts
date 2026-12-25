import {Platform} from "react-native";
import {check, PERMISSIONS, request, RESULTS} from "react-native-permissions";
import {CameraRoll} from "@react-native-camera-roll/camera-roll";
import {getStr} from "./i18n";
import {Snackbar} from "react-native-snackbar";

const canSaveOnAndroid = async () => {
	const permission =
		Number(Platform.Version) >= 33
			? PERMISSIONS.ANDROID.READ_MEDIA_IMAGES
			: PERMISSIONS.ANDROID.WRITE_EXTERNAL_STORAGE;
	const status = await check(permission);
	if (status === RESULTS.DENIED) {
		return (await request(permission)) === RESULTS.GRANTED;
	}
	return status !== RESULTS.BLOCKED && status !== RESULTS.LIMITED;
};

export const saveImg = async (uri: string) => {
	try {
		if (Platform.OS === "android" && !(await canSaveOnAndroid())) {
			Snackbar.show({
				text: getStr("permissionDenied"),
				duration: Snackbar.LENGTH_SHORT,
			});
			return;
		}

		// HarmonyOS asks for this photo only and returns no asset on cancellation.
		const asset = await CameraRoll.saveAsset(uri, {type: "photo"});
		if (!asset) return;
		Snackbar.show({
			text: getStr("saveSucceed"),
			duration: Snackbar.LENGTH_SHORT,
		});
	} catch {
		Snackbar.show({
			text: getStr("saveFailRetry"),
			duration: Snackbar.LENGTH_SHORT,
		});
	}
};
