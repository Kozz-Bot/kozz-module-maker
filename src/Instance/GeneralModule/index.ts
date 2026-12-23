import type { Method, TypeString } from '../../Schema';
import { createResourceMap, createUseFns, onEvent } from '../Common';
import { connect } from '../../Socket';
import { revokeProxy } from '../../Socket/Events/Emit/RevokeProxy';
import {
	type ProxyConfig,
	requestProxy,
} from '../../Socket/Events/Emit/RequestProxy';
import { type CommandAlias } from 'kozz-types';
import { onAskResource } from '../../Socket/Events/Handle/AskResource';
import { sendMessageToContact } from '../../Message/RoutineCreation/SendMessage';
import { createAskResource } from '../../Message/RoutineCreation/AskResource';
import { introduce } from '../../Socket/Events/Emit/Introduction';
import { onProxiedMessages } from '../../Socket/Events/Handle/ProxiedMessage';

export type ControllerInitParams<Methods extends Record<string, TypeString>> = {
	name: string;
	namespace?: string;

	address: string;
	customSocketPath?: string;

	templatePath?: string;
	/** Connect module credential. Defaults to KOZZ_MODULE_TOKEN. */
	token?: string;

	commands?: {
		boundariesToHandle: string[];
		methods?: Record<string, Method<Methods>>;
		aliases?: CommandAlias[];
	};

	proxy?: ProxyConfig | ProxyConfig[];
};

export const createModule = <Methods extends Record<string, TypeString>>({
	name,
	address,
	commands,
	proxy,
	token = process.env.KOZZ_MODULE_TOKEN,
	templatePath,
	customSocketPath,
	namespace = token
		? undefined
		: process.env.KOZZ_NAMESPACE || process.env.NAMESPACE || 'default',
}: ControllerInitParams<Methods>) => {
	const keyId = token?.match(/^kzm_([a-f0-9-]{36})\.[A-Za-z0-9_-]{43}$/)?.[1];
	if (token !== undefined && (!keyId || proxy || commands?.aliases?.length))
		throw new Error('Token de módulo inválido ou opções incompatíveis.');
	if (
		token &&
		!/^(https|wss):/.test(address) &&
		!/^(http|ws):\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(address)
	)
		throw new Error('Use HTTPS ou WSS para o Connect.');
	const { moduleUseFns, use } = createUseFns(() => instance);
	const proxies = proxy ? (Array.isArray(proxy) ? proxy : [proxy]) : [];
	let removeProxiedMessagesListener = () => {};

	const { socket, registerMethods } = connect(
		() => {
			console.log(
				`Introducing ${name} to gateway on address ${address} with socketPath ${customSocketPath} in namespace ${namespace ?? 'Connect'}`
			);
			introduce(
				socket,
				name,
				commands?.methods || {},
				commands?.aliases,
				namespace
			);
			if (proxies.length) {
				removeProxiedMessagesListener();
				removeProxiedMessagesListener = onProxiedMessages(
					socket,
					proxies,
					name
				);
				// Subscribe after registration so the gateway can resolve this module.
				socket.once(
					'introduction_ack',
					(ack: { success?: boolean; error?: string }) => {
						if (!ack?.success) {
							console.warn(
								`Could not register proxy for ${name}: ${ack?.error || 'introduction rejected'}`
							);
							return;
						}
						proxies.forEach(proxyConfig => {
							requestProxy(socket, { address, name, ...proxyConfig });
						});
					}
				);
			}
		},
		address,
		moduleUseFns,
		templatePath || '',
		name,
		commands?.boundariesToHandle || [],
		customSocketPath ?? (token ? '/wpp/automate/v1/events' : undefined),
		{ namespace, token, keyId }
	);

	const executeCommand = registerMethods(commands?.methods || {});

	const { removeResource, resourceMap, upsertResource } = createResourceMap();
	onAskResource(socket, resourceMap);

	const sendMessage = sendMessageToContact(socket, name);

	let revoke = () => {
		proxies.forEach(proxyConfig =>
			revokeProxy(socket, proxyConfig.source, proxyConfig.subscriber || name)
		);
	};

	const { on } = onEvent(socket, name);

	const ask = createAskResource(socket, {
		requester: {
			id: name,
			type: 'Handler',
			namespace,
		},
	});

	const instance = {
		name,
		commandMethods: commands?.methods || {},
		// Local invocation only: uses the same validation and middleware as socket commands.
		executeCommand,
		use,
		on,
		sendMessage,
		resources: {
			removeResource,
			upsertResource: (...args: Parameters<typeof upsertResource>) => {
				upsertResource(...args);
				return instance;
			},
		},
		proxy: {
			revoke,
		},
		ask,
		socket,
	};

	return instance;
};
