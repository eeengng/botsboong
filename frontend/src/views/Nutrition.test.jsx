// @vitest-environment happy-dom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { DEF, useStore } from '../store/useStore.js'
import { addMealEntry } from '../lib/nutrition/diary.ts'
import { proteinToFoodItem, saveCompareItem, saveProteinItem } from '../lib/nutrition/protein.ts'
import { todayISO } from '../lib/format.ts'
import { NutritionHomeCard } from '../components/NutritionHomeCard.jsx'
import Nutrition from './Nutrition.jsx'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

let host, root

beforeEach(() => {
  localStorage.clear()
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  useStore.setState({ S: JSON.parse(JSON.stringify(DEF)), user: null, ready: true })
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('Nutrition UI & Home card', () => {
  it('renders today calories, macros, and workout bonus on NutritionHomeCard and Nutrition view', () => {
    const today = todayISO()
    const s = JSON.parse(JSON.stringify(DEF))
    s.bodyweight = [{ d: today, w: 75, t: Date.now() }]
    s.workouts = [{ id: 'w1', d: today, entries: [{ id: 'e1', sets: Array.from({ length: 10 }, () => ({ w: 80, r: 8, done: true })) }] }]
    addMealEntry(s, today, 'lunch', {
      id: 'kr:1', name: '닭가슴살 샐러드', servingG: 200,
      per100g: { kcal: 150, protein: 20, carbs: 10, fat: 3 }, source: 'kr',
    }, 200, 1000)
    useStore.setState({ S: s })

    act(() => {
      root.render(
        <MemoryRouter>
          <NutritionHomeCard S={s} />
        </MemoryRouter>,
      )
    })
    expect(host.textContent).toContain('Nutrition')
    expect(host.textContent).toContain('300')
    expect(host.textContent).toContain('40')

    act(() => {
      root.render(
        <MemoryRouter initialEntries={['/nutrition']}>
          <Nutrition />
        </MemoryRouter>,
      )
    })
    expect(host.textContent).toContain('닭가슴살 샐러드')
    expect(host.textContent).toContain('Breakfast')
    expect(host.textContent).toContain('Lunch')
    expect(host.textContent).toContain('Dinner')
    expect(host.textContent).toContain('Snacks')
  })

  it('renders Protein Stock with diet-linked remaining estimate and Value Compare ranked by 20g cost', () => {
    const today = todayISO()
    const s = JSON.parse(JSON.stringify(DEF))
    const tub = saveProteinItem(s, {
      name: '임팩트 웨이', totalGrams: 1000, servingG: 30, proteinPerServingG: 21, price: 32000, purchasedDate: today, purchasedAt: 1000,
    }, 1000)
    addMealEntry(s, today, 'snack', proteinToFoodItem(tub), 60, 2000)
    saveCompareItem(s, { name: '고가 WPI', totalGrams: 1000, servingG: 30, proteinPerServingG: 24, price: 72000 }, 100)
    saveCompareItem(s, { name: '가성비 WPC', totalGrams: 2500, servingG: 30, proteinPerServingG: 21, price: 65000 }, 200)
    useStore.setState({ S: s })

    act(() => {
      root.render(
        <MemoryRouter initialEntries={['/nutrition?tab=stock']}>
          <Nutrition />
        </MemoryRouter>,
      )
    })
    expect(host.textContent).toContain('임팩트 웨이')
    expect(host.textContent).toContain('940g')

    act(() => {
      root.render(
        <MemoryRouter key="compare" initialEntries={['/nutrition?tab=compare']}>
          <Nutrition />
        </MemoryRouter>,
      )
    })
    const text = host.textContent || ''
    expect(text).toContain('가성비 WPC')
    expect(text).toContain('743₩')
    expect(text.indexOf('가성비 WPC')).toBeLessThan(text.indexOf('고가 WPI'))
  })
})
