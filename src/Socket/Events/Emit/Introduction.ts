import {
	CommandAlias,
	HandlerIntroduction,
	SignaturelessPayload,
} from 'kozz-types/dist';
import { Socket } from 'socket.io-client';
import { Method, TypeString } from '../../../Schema';

export const introduce = <
	T extends Record<string, Method<Record<string, TypeString>>>,
>(
	socket: Socket,
	handlerName: string,
	methods: T,
	aliases: CommandAlias[] = [],
	namespace?: string
) => {
	const payload: SignaturelessPayload<HandlerIntroduction> = {
		aliases,
		methods: Object.keys(methods),
		name: handlerName,
		namespace,
		role: 'handler',
	};

	socket.emit('introduction', payload);
};
