import {expect, it} from "@jest/globals";
import {InfoHelper} from "../src";

it("returns the mock invoices once and preserves the total on later pages", async () => {
    const helper = new InfoHelper();
    await helper.login({userId: "8888", password: "8888"});
    const {data, count} = await helper.getInvoiceList(1);
    expect(data.length).toBeGreaterThan(0);
    expect(data).toHaveLength(count);
    expect(data.every(({uuid}) => Number.isInteger(uuid))).toBe(true);
    expect(new Set(data.map(({bus_no}) => bus_no)).size).toBe(count);
    expect(await helper.getInvoiceList(2)).toEqual({data: [], count});
    expect(await helper.getInvoicePDF(String(data[0]!.uuid))).toMatch(/^JVBER/);
    await helper.logout();
});
