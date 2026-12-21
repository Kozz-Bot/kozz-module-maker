import { Socket } from 'socket.io-client';
import { AskResourcePayload, ProvideResourcePayload } from 'kozz-types';

type RequestData = {
	[key in keyof AskResourcePayload]: key extends 'request'
		? Omit<AskResourcePayload[key], 'id'>
		: AskResourcePayload[key];
};

/**
 * Promisified interface for askin resource to other entities connected to the
 * gateway
 * @param socket
 * @param requestData
 * @returns {Promise<ProvideResourcePayload>}
 */
export const ask = async (
	socket: Socket,
	requestData: RequestData
): Promise<ProvideResourcePayload> => {
	const requestId: `${string}/${number}` = `${requestData.responder.id}/${
		requestData.timestamp * 100 + Math.random() * 100
	}`;

	const requestPayload: AskResourcePayload = {
		...requestData,
		request: {
			...requestData.request,
			id: requestId,
		},
	};

	return new Promise((resolve, reject) => {
		socket.once(
			`reply_resource/${requestId}`,
			(payload: ProvideResourcePayload) => {
				if (payload.error) {
					reject(Object.assign(new Error(payload.error.message), payload.error));
					return;
				}
				resolve(payload);
			}
		);
		socket.emit('ask_resource', requestPayload);
	});
};
