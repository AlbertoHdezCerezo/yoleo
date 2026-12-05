/** `WebApi.connect`: who is signed in. Connecting is what every scenario does first. */
export const connect = {
  name: 'connect',
  async run ({ account }) {
    return { account }
  }
}
