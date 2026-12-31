import { ServiceUnavailableException } from '@nestjs/common'
import { CentralCatalogService } from './central-catalog.service'

const SECTORS = [
  { id: 'sec-food', name: 'Food & Drink', slug: 'food-drink', imageUrl: null },
  { id: 'sec-retail', name: 'Retail & Fashion', slug: 'retail', imageUrl: null },
]

const CATEGORIES = [
  { id: 'cat-coffee', name: 'Cafes & Coffee', sectorId: 'sec-food', slug: 'cafes', imageUrl: null },
  { id: 'cat-clothing', name: 'Clothing & Fashion', sectorId: 'sec-retail', slug: 'clothing', imageUrl: null },
]

const SUBCATEGORIES = [
  { id: 'sub-coffee', name: 'Coffee', categoryId: 'cat-coffee', slug: 'coffee', imageUrl: null },
  { id: 'sub-tea', name: 'Tea Rooms', categoryId: 'cat-coffee', slug: 'tea-rooms', imageUrl: null },
  { id: 'sub-clothing', name: 'Clothing', categoryId: 'cat-clothing', slug: 'clothing', imageUrl: null },
]

function mockResponse(body: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    json: async () => body,
  } as unknown as Response
}

function mockCentralFetch() {
  return jest.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith('/api/v1/sectors')) return mockResponse(SECTORS)
    if (url.endsWith('/api/v1/categories')) return mockResponse(CATEGORIES)
    if (url.endsWith('/api/v1/subcategories')) return mockResponse(SUBCATEGORIES)
    return mockResponse({ message: 'not found' }, false, 404)
  })
}

function createService() {
  return new CentralCatalogService({
    get: (key: string) => (key === 'MCOM_SOLUTIONS_URL' ? 'http://central.test' : undefined),
  } as never)
}

describe('CentralCatalogService', () => {
  let fetchMock: jest.Mock

  beforeEach(() => {
    fetchMock = mockCentralFetch()
    jest.spyOn(globalThis, 'fetch').mockImplementation(fetchMock as never)
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('fetches sectors, categories and subcategories from Central Hub', async () => {
    const service = createService()

    await expect(service.getSectors()).resolves.toEqual(SECTORS)
    await expect(service.getCategories()).resolves.toEqual(CATEGORIES)
    await expect(service.getSubcategories()).resolves.toEqual(SUBCATEGORIES)

    expect(fetchMock).toHaveBeenCalledWith(
      'http://central.test/api/v1/sectors',
      expect.objectContaining({ method: 'GET' }),
    )
    expect(fetchMock).toHaveBeenCalledWith(
      'http://central.test/api/v1/categories',
      expect.objectContaining({ method: 'GET' }),
    )
    expect(fetchMock).toHaveBeenCalledWith(
      'http://central.test/api/v1/subcategories',
      expect.objectContaining({ method: 'GET' }),
    )
  })

  it('filters categories by sector and subcategories by category', async () => {
    const service = createService()

    await expect(service.getCategories('sec-food')).resolves.toEqual([CATEGORIES[0]])
    await expect(service.getSubcategories('cat-coffee')).resolves.toEqual([
      SUBCATEGORIES[0],
      SUBCATEGORIES[1],
    ])
  })

  it('builds the nested sector -> category -> subcategory tree', async () => {
    const service = createService()

    const tree = await service.getTree()

    expect(tree).toHaveLength(2)
    expect(tree[0]).toMatchObject({
      id: 'sec-food',
      categories: [
        {
          id: 'cat-coffee',
          subcategories: [
            { id: 'sub-coffee', name: 'Coffee' },
            { id: 'sub-tea', name: 'Tea Rooms' },
          ],
        },
      ],
    })
  })

  it('caches Central responses for the TTL window', async () => {
    const service = createService()

    await service.getSectors()
    await service.getSectors()
    await service.getSectors()

    const sectorCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).endsWith('/api/v1/sectors'),
    )
    expect(sectorCalls).toHaveLength(1)
  })

  it('accepts a { data: [...] } envelope from Central', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(mockResponse({ data: SECTORS }) as never)
    const service = createService()

    await expect(service.getSectors()).resolves.toEqual(SECTORS)
  })

  it('serves the last successful snapshot when Central is temporarily unavailable', async () => {
    const service = createService()
    await service.getSectors()

    // Expire the cache by advancing time, then simulate an outage.
    const now = Date.now()
    jest.spyOn(Date, 'now').mockReturnValue(now + 61_000)
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('ECONNREFUSED'))

    await expect(service.getSectors()).resolves.toEqual(SECTORS)
  })

  it('throws a 503 when Central is unavailable and no snapshot exists', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('ECONNREFUSED'))
    const service = createService()

    await expect(service.getSectors()).rejects.toBeInstanceOf(ServiceUnavailableException)
  })
})
