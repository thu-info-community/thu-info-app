import {beforeEach, expect, jest, test} from "@jest/globals";
import Share from "react-native-share";
import {Snackbar} from "react-native-snackbar";
import {shareFile} from "../src/utils/shareFile";

jest.mock("react-native-share", () => ({open: jest.fn()}));
jest.mock("react-native-snackbar", () => ({
	Snackbar: {show: jest.fn(), LENGTH_SHORT: 0},
}));
jest.mock("../src/utils/i18n", () => ({getStr: (key: string) => key}));

const open = jest.mocked(Share.open);
const calendar = {url: "file:///schedule.ics", type: "text/calendar"};
const invoice = {url: "data:application/pdf;base64,JVBERg==", filename: "invoice.pdf"};

beforeEach(() => {
	jest.clearAllMocks();
});

test.each([calendar, invoice])("dismissing $url stays silent", async (options) => {
	open.mockResolvedValueOnce({success: false, dismissedAction: true, message: ""});
	expect(await shareFile(options)).toBe(false);
	expect(open).toHaveBeenCalledWith({...options, failOnCancel: false});
	expect(Snackbar.show).not.toHaveBeenCalled();
});

test("completed sharing lets the caller display success", async () => {
	open.mockResolvedValueOnce({success: true, message: "shared"});
	expect(await shareFile(calendar)).toBe(true);
	expect(Snackbar.show).not.toHaveBeenCalled();
});

test("a native sharing error is handled and reported once", async () => {
	open.mockRejectedValueOnce(new Error("Cannot share file"));
	expect(await shareFile(invoice)).toBe(false);
	expect(Snackbar.show).toHaveBeenCalledTimes(1);
	expect(Snackbar.show).toHaveBeenCalledWith(
		expect.objectContaining({text: "shareFailRetry"}),
	);
});
