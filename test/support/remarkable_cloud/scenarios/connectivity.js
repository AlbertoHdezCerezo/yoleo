/** `Account#checkConnectivity` passes (#140, UC46). */
export const connectivity = {
  name: 'connectivity',
  async run ({ account }) {
    await account.checkConnectivity()
    return {}
  }
}
