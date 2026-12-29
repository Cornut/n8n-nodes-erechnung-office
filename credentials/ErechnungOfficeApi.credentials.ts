import type { IAuthenticateGeneric, Icon, ICredentialTestRequest, ICredentialType, INodeProperties } from 'n8n-workflow';

export class ErechnungOfficeApi implements ICredentialType {
	name = 'erechnungOfficeApi';

	displayName = 'eRechnung Office API';

	icon: Icon = 'file:erechnung.svg';

	documentationUrl = 'https://erechnungoffice.de/api-dokumentation';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description: 'Created on the website under "Konto", tab "API Schlüssel"',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://erechnungoffice.de',
			description: 'Change only for an on-premise installation',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: { headers: { Authorization: '=Bearer {{$credentials.apiKey}}' } },
	};

	test: ICredentialTestRequest = {
		request: { baseURL: '={{$credentials.baseUrl}}', url: '/api/customers' },
	};
}
