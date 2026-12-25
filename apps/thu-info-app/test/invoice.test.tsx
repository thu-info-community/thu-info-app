import {afterEach, expect, jest, test} from "@jest/globals";
import {cleanup, fireEvent, render, screen} from "@testing-library/react-native";
import {Platform} from "react-native";
import Share from "react-native-share";
import type {RootNav} from "../src/components/Root";
import {NetworkRetry} from "../src/components/easySnackbars";
import {helper} from "../src/redux/store";
import {InvoiceScreen} from "../src/ui/home/invoice";

jest.mock("../src/redux/store", () => ({
	helper: {
		getInvoiceList: jest.fn(async () => ({
			data: [{uuid: 123, bus_no: "1", financial_item_name: "场地费", inv_no: "42", inv_amount: 15}],
		})),
		getInvoicePDF: jest.fn(async () => "JVBERg=="),
	},
}));
jest.mock("../src/assets/themes/themes", () => () => ({colors: {}}));
jest.mock("../src/components/themedRefreshControl", () => ({ThemedRefreshControl: () => null}));
jest.mock("../src/components/easySnackbars", () => ({NetworkRetry: jest.fn()}));
jest.mock("../src/utils/i18n", () => ({getStr: (key: string) => key}));
jest.mock("react-native-snackbar", () => ({Snackbar: {show: jest.fn()}}));
jest.mock("react-native-share", () => ({open: jest.fn(async () => ({success: true}))}));

const navigate = jest.fn();
const openInvoice = async (os: string) => {
	jest.replaceProperty(Platform, "OS", os as typeof Platform.OS);
	await render(<InvoiceScreen navigation={{navigate} as unknown as RootNav} />);
	await fireEvent.press(await screen.findByText("场地费"));
};

afterEach(async () => {
	await cleanup();
	jest.restoreAllMocks();
	jest.clearAllMocks();
});

test("HarmonyOS shares the invoice without mounting a PDF viewer", async () => {
	await openInvoice("harmony");
	expect(helper.getInvoicePDF).toHaveBeenCalledWith("123");
	expect(Share.open).toHaveBeenCalledWith({
		url: "data:application/pdf;base64,JVBERg==",
		filename: "场地费-42",
		failOnCancel: false,
	});
	expect(navigate).not.toHaveBeenCalled();
});

test.each(["android", "ios"])("%s still opens the invoice preview", async (os) => {
	await openInvoice(os);
	expect(navigate).toHaveBeenCalledWith("InvoicePDF", {
		base64: "JVBERg==",
		filename: "场地费-42",
	});
	expect(Share.open).not.toHaveBeenCalled();
});

test("a failed invoice request reports the error without opening a share panel", async () => {
	const error = new Error("offline");
	jest.mocked(helper.getInvoicePDF).mockRejectedValueOnce(error);
	await openInvoice("harmony");
	expect(NetworkRetry).toHaveBeenCalledWith(error);
	expect(Share.open).not.toHaveBeenCalled();
	expect(navigate).not.toHaveBeenCalled();
});
