import {
  Controller,
  Inject,
  Post,
  Get,
  Body,
  Headers,
  Req,
  HttpCode,
  Header,
} from '@nestjs/common'

import { AuthService } from './auth.service'
import { success } from '../common/api-response'

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService)
    private readonly auth: AuthService
  ) {}

  @Post('login')
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  async login(
    @Body() input: unknown,
    @Req() request: { ip?: string; socket: { remoteAddress?: string }
    }
  ) {
    return success(
      await this.auth.login(
        input,
        request.ip ?? request.socket.remoteAddress ?? 'unknown'
      )
    )
  }

  @Post('refresh')
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  async refresh(@Body() input: unknown) {
    return success(await this.auth.refresh(input))
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  async me(
    @Headers('authorization') authorization: string
  ) {
    const claims =
      await this.auth.authenticate(authorization)

    return success(
      await this.auth.profile(claims.sub)
    )
  }

  @Post('logout')
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  async logout(
    @Headers('authorization') authorization: string
  ) {
    return success(
      await this.auth.logout(authorization)
    )
  }

  @Post('logout-all')
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  async logoutAll(
    @Headers('authorization') authorization: string
  ) {
    return success(
      await this.auth.logoutAll(authorization)
    )
  }
}
