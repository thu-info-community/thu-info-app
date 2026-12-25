import Share, {type ShareOptions} from "react-native-share";
import {Snackbar} from "react-native-snackbar";
import {getStr} from "./i18n";

export const shareFile = async (options: ShareOptions): Promise<boolean> => {
	try {
		const result = await Share.open({...options, failOnCancel: false});
		return result.success;
	} catch {
		Snackbar.show({
			text: getStr("shareFailRetry"),
			duration: Snackbar.LENGTH_SHORT,
		});
		return false;
	}
};

export const shareInvoicePDF = (base64: string, filename: string) =>
	shareFile({url: `data:application/pdf;base64,${base64}`, filename});
