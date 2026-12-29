import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	type IBinaryKeyData,
	type IDataObject,
	type IExecuteFunctions,
	type IHttpRequestMethods,
	type INodeExecutionData,
	type INodeType,
	type INodeTypeDescription,
	type JsonObject,
} from 'n8n-workflow';

/** Operations of the invoice API: https://erechnungoffice.de/api-dokumentation */
export class ErechnungOffice implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'eRechnung Office',
		name: 'erechnungOffice',
		icon: 'file:erechnung.svg',
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"]}}',
		description: 'Create, check and convert German e-invoices (ZUGFeRD, XRechnung)',
		defaults: { name: 'eRechnung Office' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'erechnungOfficeApi', required: true }],
		properties: [
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Convert XML', value: 'convert', action: 'Convert an invoice XML to a PDF', description: 'Turn an invoice XML into a readable ZUGFeRD PDF (uses quota)' },
					{ name: 'Create', value: 'create', action: 'Create an e invoice', description: 'Create the e-invoice as PDF and XML from fields and lines (uses quota)' },
					{ name: 'List', value: 'list', action: 'List saved e invoices', description: 'List the e-invoices saved in the account' },
					{ name: 'Read', value: 'detect', action: 'Read fields from an invoice file', description: 'Read fields and lines from a Word, Excel or PDF invoice' },
					{ name: 'Validate', value: 'validate', action: 'Validate an e invoice', description: 'Check whether an XML or ZUGFeRD PDF is a valid e-invoice' },
				],
				default: 'create',
			},
			{
				displayName: 'Input Binary Field',
				name: 'binaryField',
				type: 'string',
				default: 'data',
				required: true,
				displayOptions: { show: { operation: ['convert', 'detect', 'validate'] } },
				hint: 'The name of the input binary field containing the file',
			},
			{
				displayName: 'Fields',
				name: 'fields',
				type: 'json',
				default: '={{ $json.fields }}',
				required: true,
				displayOptions: { show: { operation: ['create'] } },
				description: 'Invoice fields as key and text value, for example {"invoice.number": "RE-1"}. The keys are listed at /api/fields. Seller data comes from the account.',
			},
			{
				displayName: 'Lines',
				name: 'lines',
				type: 'json',
				default: '={{ $json.lines }}',
				required: true,
				displayOptions: { show: { operation: ['create'] } },
				description: 'List of invoice lines with description, quantity, unit, unitPrice and vatRate',
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add option',
				default: {},
				displayOptions: { show: { operation: ['create'] } },
				options: [
					{ displayName: 'Confirmed Warnings', name: 'ignore', type: 'json', default: '[]', description: 'List of warnings, word for word, that you have checked and accept' },
					{ displayName: 'Customer Number', name: 'customer_number', type: 'string', default: '', description: 'Fills the buyer from the address book' },
					{ displayName: 'Layout Binary Field', name: 'layoutField', type: 'string', default: 'data', description: 'Input binary field with the Word, Excel or PDF invoice that gives the PDF its look' },
					{
						displayName: 'Profile',
						name: 'profile',
						type: 'options',
						options: [
							{ name: 'XRechnung', value: 'xrechnung' },
							{ name: 'ZUGFeRD', value: 'zugferd' },
						],
						default: 'zugferd',
						description: 'XRechnung is what German authorities ask for',
					},
				],
			},
			{
				displayName: 'Filters',
				name: 'filters',
				type: 'collection',
				placeholder: 'Add filter',
				default: {},
				displayOptions: { show: { operation: ['list'] } },
				options: [
					{ displayName: 'Buyer', name: 'customer', type: 'string', default: '', description: 'Part of the buyer name' },
					{ displayName: 'From', name: 'from', type: 'string', default: '', placeholder: '2026-01-01', description: 'Earliest invoice date (YYYY-MM-DD)' },
					{ displayName: 'Search', name: 'q', type: 'string', default: '', description: 'Text anywhere in the invoice' },
					{ displayName: 'To', name: 'to', type: 'string', default: '', placeholder: '2026-12-31', description: 'Latest invoice date (YYYY-MM-DD)' },
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const out: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const { baseUrl } = await this.getCredentials<{ baseUrl: string }>('erechnungOfficeApi', i);
				const request = async (method: IHttpRequestMethods, path: string, data: { body?: IDataObject; qs?: IDataObject }) =>
					(await this.helpers.httpRequestWithAuthentication.call(this, 'erechnungOfficeApi', {
						method, url: `${baseUrl.replace(/\/+$/, '')}/api/invoices${path}`, json: true, ...data,
					})) as IDataObject;
				const file = async (field: string): Promise<IDataObject> => {
					const { fileName, fileExtension } = this.helpers.assertBinaryData(i, field);
					const extension = fileName?.includes('.') ? fileName.split('.').pop() : fileExtension;
					return {
						name: `rechnung.${extension}`,
						file: (await this.helpers.getBinaryDataBuffer(i, field)).toString('base64'),
					};
				};
				const json = (value: unknown, name: string) => {
					if (typeof value !== 'string') return value;
					try {
						return JSON.parse(value) as unknown;
					} catch {
						throw new NodeOperationError(this.getNode(), `"${name}" is not valid JSON`, { itemIndex: i });
					}
				};

				const operation = this.getNodeParameter('operation', i) as string;
				if (operation === 'list') {
					const qs = this.getNodeParameter('filters', i) as IDataObject;
					const { invoices } = await request('GET', '', { qs });
					out.push(...(invoices as IDataObject[]).map((invoice) => ({ json: invoice, pairedItem: { item: i } })));
				} else if (operation === 'detect' || operation === 'validate') {
					const body = await file(this.getNodeParameter('binaryField', i) as string);
					out.push({ json: await request('POST', `/${operation}`, { body }), binary: items[i].binary, pairedItem: { item: i } });
				} else {
					let body: IDataObject;
					if (operation === 'convert') {
						body = await file(this.getNodeParameter('binaryField', i) as string);
					} else {
						const { layoutField, ignore, ...options } = this.getNodeParameter('options', i) as IDataObject;
						body = {
							...options,
							fields: json(this.getNodeParameter('fields', i), 'Fields') as IDataObject,
							lines: json(this.getNodeParameter('lines', i), 'Lines') as IDataObject[],
							...(ignore ? { ignore: json(ignore, 'Confirmed Warnings') as string[] } : {}),
							...(layoutField ? await file(layoutField as string) : {}),
						};
					}
					const made = await request('POST', operation === 'convert' ? '/convert' : '', { body, qs: { format: 'json' } });
					const binary: IBinaryKeyData = {
						pdf: await this.helpers.prepareBinaryData(Buffer.from(made.pdf as string, 'base64'), 'erechnung.pdf', 'application/pdf'),
						xml: await this.helpers.prepareBinaryData(Buffer.from(made.xml as string), 'erechnung.xml', 'application/xml'),
					};
					out.push({ json: { id: made.id, warnings: made.warnings }, binary, pairedItem: { item: i } });
				}
			} catch (error) {
				if (this.continueOnFail()) {
					out.push({ json: { error: error.message }, pairedItem: { item: i } });
					continue;
				}
				if (error instanceof NodeOperationError) throw new NodeOperationError(this.getNode(), error, { itemIndex: i });
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}
		return [out];
	}
}
