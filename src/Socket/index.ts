import { ManagerOptions, SocketOptions, io } from 'socket.io-client';
import { signInNodeEnvironment } from '../util';
import { Method } from '../Schema';
import { UseFn } from '../Instance/Common';
import { onCommand } from './Events/Handle/Command';

export const connect = (
	onConnect: (...args: any[]) => any,
	address: string,
	moduleUseFns: UseFn[],
	templatePath: string,
	handlerName: string,
	boundariesToHandle: string[],
	socketPath: string = '/socket.io/',
	{
		namespace,
		token,
		keyId,
	}: { namespace?: string; token?: string; keyId?: string } = {}
) => {
	const connectionObj: Partial<SocketOptions & ManagerOptions> = {
		path: socketPath,
		autoConnect: false,
		auth: done => {
			if (token) return done({ token });
			const proof = {
				purpose: 'kozz-handshake',
				challenge: socket.io.engine.id,
				role: 'handler',
				name: handlerName,
				namespace,
			};
			void signInNodeEnvironment(proof).then(
				signed =>
					done({ ...proof, signature: signed.signature.toString('base64') }),
				() => done({})
			);
		},
		...(keyId
			? {
					forceNew: true,
					transports: ['websocket'],
					addTrailingSlash: false,
					query: { moduleKeyId: keyId },
					reconnectionAttempts: 5,
				}
			: {}),
	};

	const socket = io(address, connectionObj);

	socket.on('connect', onConnect);
	socket.connect();

	const registerMethods = <
		T extends Record<string, Method<Record<string, any>>>,
	>(
		methods: T
	) =>
		onCommand(
			socket,
			methods,
			moduleUseFns,
			handlerName,
			templatePath,
			boundariesToHandle
		);

	return {
		socket,
		registerMethods,
	};
};
