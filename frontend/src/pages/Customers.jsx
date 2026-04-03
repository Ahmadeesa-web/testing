import React from 'react'
import { PartyPage } from './PartyPage'
import { customersApi } from '../api'

export default function Customers() {
  return <PartyPage title="Customers" subtitle="Manage your customers" api={customersApi} type="Customer" />
}
