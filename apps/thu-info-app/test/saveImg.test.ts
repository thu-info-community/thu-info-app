import {afterEach, expect, jest, test} from "@jest/globals";
import {Platform} from "react-native";
import {check, PERMISSIONS, request, RESULTS} from "react-native-permissions";
import {CameraRoll, type PhotoIdentifier} from "@react-native-camera-roll/camera-roll";
import {saveImg} from "../src/utils/saveImg";

jest.mock("@react-native-camera-roll/camera-roll", () => ({
	CameraRoll: {saveAsset: jest.fn()},
}));
jest.mock("react-native-snackbar", () => ({
	Snackbar: {show: jest.fn(), LENGTH_SHORT: 0},
}));
jest.mock("../src/utils/i18n", () => ({getStr: (key: string) => key}));

const uri = "https://example.org/calendar.jpg";
const save = jest.mocked(CameraRoll.saveAsset);
const {Snackbar} = jest.requireMock<{Snackbar: {show: jest.Mock}}>("react-native-snackbar");

afterEach(() => {
	jest.restoreAllMocks();
	jest.clearAllMocks();
});

test.each(["harmony", "ios"])("%s saves without Android permissions", async (os) => {
	jest.replaceProperty(Platform, "OS", os as typeof Platform.OS);
	save.mockResolvedValueOnce({} as PhotoIdentifier);
	await saveImg(uri);
	expect(check).not.toHaveBeenCalled();
	expect(request).not.toHaveBeenCalled();
	expect(save).toHaveBeenCalledWith(uri, {type: "photo"});
	expect(Snackbar.show).toHaveBeenCalledWith(expect.objectContaining({text: "saveSucceed"}));
});

test("cancelling the HarmonyOS save dialog stays silent", async () => {
	jest.replaceProperty(Platform, "OS", "harmony" as typeof Platform.OS);
	await saveImg(uri);
	expect(save).toHaveBeenCalledTimes(1);
	expect(Snackbar.show).not.toHaveBeenCalled();
});

test("a rejected photo save reports failure", async () => {
	jest.replaceProperty(Platform, "OS", "harmony" as typeof Platform.OS);
	save.mockRejectedValueOnce(new Error("save failed"));
	await saveImg(uri);
	expect(Snackbar.show).toHaveBeenCalledWith(expect.objectContaining({text: "saveFailRetry"}));
});

test.each([
	[32, PERMISSIONS.ANDROID.WRITE_EXTERNAL_STORAGE],
	[33, PERMISSIONS.ANDROID.READ_MEDIA_IMAGES],
] as const)("Android API %i requests the corresponding permission", async (api, permission) => {
	jest.replaceProperty(Platform, "OS", "android");
	jest.spyOn(Platform, "Version", "get").mockReturnValue(api);
	jest.mocked(check).mockResolvedValueOnce(RESULTS.DENIED);
	jest.mocked(request).mockResolvedValueOnce(RESULTS.GRANTED);
	await saveImg(uri);
	expect(check).toHaveBeenCalledWith(permission);
	expect(request).toHaveBeenCalledWith(permission);
	expect(save).toHaveBeenCalledTimes(1);
});

test("Android blocked access prevents saving", async () => {
	jest.replaceProperty(Platform, "OS", "android");
	jest.mocked(check).mockResolvedValueOnce(RESULTS.BLOCKED);
	await saveImg(uri);
	expect(request).not.toHaveBeenCalled();
	expect(save).not.toHaveBeenCalled();
	expect(Snackbar.show).toHaveBeenCalledWith(expect.objectContaining({text: "permissionDenied"}));
});
