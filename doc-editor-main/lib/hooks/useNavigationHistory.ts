'use client'

import {
  usePathname,
} from 'next/navigation'

import {
  useEffect,
} from 'react'

export function useNavigationHistory() {

  const pathname =
    usePathname()

  useEffect(() => {

    const currentPage =
      sessionStorage.getItem(
        'currentPage'
      )

    if (

      currentPage &&

      currentPage !== pathname &&

      !currentPage.startsWith(
        '/login'
      )

    ) {

      sessionStorage.setItem(
        'lastPage',
        currentPage
      )

    }

    sessionStorage.setItem(
      'currentPage',
      pathname
    )

  }, [pathname])

}