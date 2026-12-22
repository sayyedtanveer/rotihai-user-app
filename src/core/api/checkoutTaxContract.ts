export type CheckoutTaxLine = {
  id: string;
  description: string;
  quantity: number;
  charge: "food" | "delivery" | "platform";
  code: string;
  rateBps: number;
  inclusive: boolean;
  treatment: "taxable" | "exempt" | "nil_rated" | "zero_rated" | "out_of_scope";
  policy?: {policyId:string;policyVersion:number;profileVersion:string};
  issuerId?:string;
  supplierId?:string;
  ruleId: string;
  ruleVersion: number;
  placeOfSupply: string;
  liablePartyId: string;
  section95: boolean;
  sourceUrl: string;
  grossPaise: number;
  discountPaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  utgstPaise: number;
  igstPaise: number;
  gstPaise: number;
  totalPaise: number;
  issuer: { name: string; address: string; gstin: string; fssai?: string };
  irnRequired: boolean;
};

export type CheckoutTaxes = {
  version: 1;
  supplyDay: string;
  lines: CheckoutTaxLine[];
  gstPaise: number;
  includedPaise: number;
  additionalPaise: number;
};
