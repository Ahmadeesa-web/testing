import React from 'react'
import { PartyPage } from './PartyPage'
import { suppliersApi } from '../api'

export default function Suppliers() {
  return <PartyPage title="Suppliers" subtitle="Manage your chemical suppliers" api={suppliersApi} type="Supplier" />
}
