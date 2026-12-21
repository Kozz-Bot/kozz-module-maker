import type { MessageReceivedByGateway, ReplyListOptions, SendMessagePayload } from 'kozz-types';
import type { Socket } from 'socket.io-client';
import { replyWithText } from '../../PayloadCreation/Reply';

export const withList = (socket: Socket, message: MessageReceivedByGateway) =>
	(body: string, options: ReplyListOptions) => {
		const fallback = options.sections.flatMap(section => section.rows.map(row => `${row.label}: ${row.command}`)).join('\n');
		const payload: SendMessagePayload = { ...replyWithText(message, `${body}\n\n${fallback}`),
			interactive: { ...options, type: 'list', allowedContactId: options.audience === 'chat' ? undefined : message.from } };
		socket.emit('reply_with_text', payload);
	};
