FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY Directory.Build.props ./
COPY apps/api/src/Movely.Api/Movely.Api.csproj ./api/
RUN dotnet restore api/Movely.Api.csproj
COPY apps/api/src/Movely.Api/ ./api/
RUN dotnet publish api/Movely.Api.csproj -c Release --no-restore -o /out /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
ENV ASPNETCORE_ENVIRONMENT=Production ASPNETCORE_HTTP_PORTS=8080 Hosting__RequireConfiguration=true
COPY --from=build /out ./
RUN mkdir /keys && chown "$APP_UID" /keys && chmod 700 /keys
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "Movely.Api.dll"]
